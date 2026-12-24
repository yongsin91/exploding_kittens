// Issue #172 — the draw-pile badge was 24x24 px with 12 px Pixelify Sans
// digits. At that size the coarse bitmap curve of "2" closes and reads as
// "8", and a two-digit count barely fits. These tests pin the readable
// minimum: the badge box must be at least 30x30 px and the digit font at
// least --font-size-sm (14 px), on desktop and on a 360 px phone, with a
// real two-digit starting deck (3 players deal a 29-card draw pile).

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn, setupControlledGame} = require('./helpers');

// Issue #207: the badge now uses 16 px, the next grid multiple above the #172
// readable floor (14 px). #213 keeps that size discipline but switches the
// glyphs to the display font (Pixelify Sans), so the grid is retained as a
// regression guard rather than a Silkscreen stroke requirement.
const MIN_FONT_SIZE = 16;
// The badge is widened from 32 px to 36 px so a two-digit count keeps
// >= 2 px clearance on each side. 34 px is the asserted floor (the ticket's
// widened range starts at 34 px).
const MIN_BADGE_SIZE = 34;

/**
 * Read every metric the deck-count badge is judged on.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<object>}
 */
async function readDeckBadge(page) {
    const badge = page.locator('#deck-count');
    await expect(badge).toBeVisible();

    const style = await badge.evaluate((el) => {
        const computed = getComputedStyle(el);
        const root = getComputedStyle(document.documentElement);
        // Resolve palette tokens to computed colours so rgb()/hex notations match.
        const probe = document.createElement('div');
        document.body.appendChild(probe);
        const resolve = (token) => {
            probe.style.backgroundColor = root.getPropertyValue(token).trim();
            return getComputedStyle(probe).backgroundColor;
        };
        const palettePrimary = resolve('--color-primary');
        const paletteBgDark = resolve('--color-bg-dark');
        probe.remove();
        return {
            fontSize: parseFloat(computed.fontSize),
            fontFamily: computed.fontFamily,
            fontWeight: computed.fontWeight,
            borderRadius: computed.borderRadius,
            backgroundColor: computed.backgroundColor,
            color: computed.color,
            scrollWidth: el.scrollWidth,
            scrollHeight: el.scrollHeight,
            clientWidth: el.clientWidth,
            clientHeight: el.clientHeight,
            text: el.textContent.trim(),
            palettePrimary,
            paletteBgDark,
            displayFont: root.getPropertyValue('--font-display').trim()
        };
    });

    const box = await badge.boundingBox();
    const pileBox = await page.locator('.table-zone--draw .deck-pile').boundingBox();

    return {style, box, pileBox};
}

/**
 * Assert the badge is big enough and its digits render at the readable size.
 * @param {object} badge - Result of readDeckBadge()
 */
function expectReadableBadge(badge) {
    const {style, box} = badge;

    expect(style.fontSize).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
    expect(style.fontSize % 8).toBe(0);
    expect(box.width).toBeGreaterThanOrEqual(MIN_BADGE_SIZE);
    expect(box.height).toBeGreaterThanOrEqual(MIN_BADGE_SIZE);

    // Still a hard-edged pixel-art circle in the palette colours.
    expect(style.borderRadius).toBe('50%');
    expect(style.backgroundColor).toBe(style.palettePrimary);
    expect(style.color).toBe(style.paletteBgDark);
}

/**
 * Assert the badge stays anchored to the bottom-right corner of the deck pile.
 * @param {object} badge - Result of readDeckBadge()
 */
function expectBottomRightBadge(badge) {
    const {box, pileBox} = badge;
    const rightGap = pileBox.x + pileBox.width - (box.x + box.width);
    const bottomGap = pileBox.y + pileBox.height - (box.y + box.height);

    // Inside the pile, flush to the bottom-right within the 4 px inset.
    expect(rightGap).toBeGreaterThanOrEqual(0);
    expect(rightGap).toBeLessThanOrEqual(8);
    expect(bottomGap).toBeGreaterThanOrEqual(0);
    expect(bottomGap).toBeLessThanOrEqual(8);
}

/**
 * Assert the badge's text is fully inside the circle — no clipping or
 * overflow for two-digit counts.
 * @param {object} badge - Result of readDeckBadge()
 */
function expectTextFits(badge) {
    const {style} = badge;
    expect(style.scrollWidth).toBeLessThanOrEqual(style.clientWidth);
    expect(style.scrollHeight).toBeLessThanOrEqual(style.clientHeight);
}

/**
 * Start a real 3-player game. The opening draw pile is 29 cards, so the badge
 * renders a genuine two-digit count (issue #172: "15" at game start).
 * @param {import('@playwright/test').Page} page
 */
async function startThreePlayerGame(page) {
    await gotoGame(page);
    await startGame(page, {playerCount: 3});
    await waitForHumanTurn(page);
}

test.describe('Deck count badge is readable (#172)', () => {
    test('desktop: badge and digits meet the readable minimum', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

        const badge = await readDeckBadge(page);
        expectReadableBadge(badge);
        expectBottomRightBadge(badge);
        expectTextFits(badge);

        // Since #213 the badge digits use the display font (Pixelify Sans) —
        // the same family the owner finds readable on the AI opponent names.
        const firstFamily = (value) =>
            value.replace(/["']/g, '').split(',')[0].trim().toLowerCase();
        expect(firstFamily(badge.style.fontFamily)).toBe('pixelify sans');
        expect(firstFamily(badge.style.fontFamily)).toBe(firstFamily(badge.style.displayFont));
        // The numeric font no longer leads the badge stack.
        expect(firstFamily(badge.style.fontFamily)).not.toBe('silkscreen');
    });

    test('desktop: a two-digit deck count fits without overflow', async ({page}) => {
        await startThreePlayerGame(page);

        const badge = await readDeckBadge(page);
        expect(badge.style.text).toMatch(/^\d{2}$/);
        expect(Number(badge.style.text)).toBeGreaterThan(20);

        expectReadableBadge(badge);
        expectTextFits(badge);

        // The two digits are not squashed together or clipped at the edges.
        const textBox = await page.locator('#deck-count').evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const rect = range.getBoundingClientRect();
            return {width: rect.width, height: rect.height};
        });
        expect(textBox.width).toBeLessThanOrEqual(badge.box.width - 4);
        expect(textBox.height).toBeLessThanOrEqual(badge.box.height - 4);
    });

    test.describe('360 px phone viewport', () => {
        test.use({viewport: {width: 360, height: 740}});

        test('360 px: badge and digits meet the readable minimum', async ({page}) => {
            await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

            const badge = await readDeckBadge(page);
            expectReadableBadge(badge);
            expectBottomRightBadge(badge);
            expectTextFits(badge);

            // Still fully on-screen at the phone width.
            expect(badge.box.x).toBeGreaterThanOrEqual(0);
            expect(badge.box.x + badge.box.width).toBeLessThanOrEqual(360);
        });

        test('360 px: a two-digit deck count fits without overflow', async ({page}) => {
            await startThreePlayerGame(page);

            const badge = await readDeckBadge(page);
            expect(badge.style.text).toMatch(/^\d{2}$/);
            expect(Number(badge.style.text)).toBeGreaterThan(20);

            expectReadableBadge(badge);
            expectBottomRightBadge(badge);
            expectTextFits(badge);
        });
    });
});
