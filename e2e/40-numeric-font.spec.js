// Issue #205 — numeric readouts are unreadable in Pixelify Sans: the glyph's
// open silhouette makes "5" read like a mirrored "2". The fix is a second
// self-hosted pixel font for numerals, Silkscreen (OFL), exposed as
// --font-numeric and applied to numeric-only readouts:
//   #attack-turn-counter, #nope-countdown, .stats-card__value,
//   #player-count-display (.slider-value on the setup screen).
// Mixed text (the defuse readout "N cards", opponent "N cards") keeps the
// display font — verified here so the split does not leak.
//
// Issue #213 — the draw-pile number is the one deliberate exception: the owner
// finds the display font (Pixelify Sans, semibold) more readable for the deck
// count, so #deck-count now uses --font-display while every other numeral
// stays on Silkscreen.
//
// These tests pin: the remaining numerals resolve to Silkscreen, the deck count
// resolves to the display font, the fonts are really loaded (self-hosted, no
// CDN), and a two-digit deck count still fits the 36 px badge on desktop and on
// a 360 px phone. #207 keeps the numeric sizes on Silkscreen's 8 px design
// grid so the digit strokes stay crisp; #213 keeps the 16 px deck-count size.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn, setupControlledGame} = require('./helpers');

const NUMERIC_FONT = 'Silkscreen';
const DISPLAY_FONT = 'Pixelify Sans';
const EXTERNAL_FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

/**
 * First (highest-priority) family of an element's computed font-family.
 * @param {string} value - computed font-family
 * @returns {string} normalised family name
 */
function firstFamily(value) {
    return value.replace(/["']/g, '').split(',')[0].trim().toLowerCase();
}

/**
 * Computed font-family of the first element matching the selector.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 * @returns {Promise<string>}
 */
async function computedFontFamily(page, selector) {
    return page
        .locator(selector)
        .first()
        .evaluate((el) => getComputedStyle(el).fontFamily);
}

/**
 * Assert an element's numerals resolve to Silkscreen.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 */
async function expectNumericFont(page, selector) {
    await expect.poll(() => computedFontFamily(page, selector)).toContain(NUMERIC_FONT);
    const family = await computedFontFamily(page, selector);
    expect(firstFamily(family)).toBe(NUMERIC_FONT.toLowerCase());
    // The display font stays in the stack as the fallback.
    expect(family).toContain(DISPLAY_FONT);
}

/**
 * Assert an element's numerals resolve to the display font (#213 deck count).
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 */
async function expectDisplayFont(page, selector) {
    await expect.poll(() => computedFontFamily(page, selector)).toContain(DISPLAY_FONT);
    const family = await computedFontFamily(page, selector);
    expect(firstFamily(family)).toBe(DISPLAY_FONT.toLowerCase());
    expect(firstFamily(family)).not.toBe(NUMERIC_FONT.toLowerCase());
}

/**
 * Whether a (family, weight) pair really loads from the self-hosted files.
 * `document.fonts.load()` forces the fetch of the matching @font-face rule, so
 * a broken/missing woff2 path fails instead of silently falling back.
 * @param {import('@playwright/test').Page} page
 * @param {string} fontName
 * @param {number} weight
 * @returns {Promise<boolean>}
 */
async function isFontLoaded(page, fontName, weight) {
    return page.evaluate(
        async ({name, weightValue}) => {
            const spec = `${weightValue} 16px "${name}"`;
            const faces = await document.fonts.load(spec, '0123456789');
            if (faces.length === 0) return false;
            await document.fonts.ready;
            return document.fonts.check(spec, '0123456789');
        },
        {name: fontName, weightValue: weight}
    );
}

/**
 * Start a real 3-player game: the opening draw pile is 29 cards, so the badge
 * renders a genuine two-digit count.
 * @param {import('@playwright/test').Page} page
 */
async function startThreePlayerGame(page) {
    await gotoGame(page);
    await startGame(page, {playerCount: 3});
    await waitForHumanTurn(page);
}

/**
 * Read the deck badge geometry and text metrics.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<object>}
 */
async function readDeckBadge(page) {
    const badge = page.locator('#deck-count');
    await expect(badge).toBeVisible();

    const style = await badge.evaluate((el) => {
        const computed = getComputedStyle(el);
        const range = document.createRange();
        range.selectNodeContents(el);
        const textRect = range.getBoundingClientRect();
        return {
            fontSize: parseFloat(computed.fontSize),
            fontFamily: computed.fontFamily,
            text: el.textContent.trim(),
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
            scrollHeight: el.scrollHeight,
            clientHeight: el.clientHeight,
            textWidth: textRect.width,
            textHeight: textRect.height
        };
    });

    const box = await badge.boundingBox();
    return {style, box};
}

/**
 * The two-digit count is fully inside the circle — no clipping, no squashing
 * against the rim.
 * @param {object} badge - Result of readDeckBadge()
 */
function expectTwoDigitsFitBadge(badge) {
    const {style, box} = badge;

    expect(style.text).toMatch(/^\d{2}$/);
    // #213: Pixelify digits are narrower than Silkscreen's, so the two-digit
    // count should have at least as much gutter as before. #207 requires
    // >= 2 px clearance on each side; still asserted here.
    expect(style.textWidth).toBeLessThanOrEqual(box.width - 4);
    expect(style.textHeight).toBeLessThanOrEqual(box.height - 4);
    expect(style.scrollWidth).toBeLessThanOrEqual(style.clientWidth);
    expect(style.scrollHeight).toBeLessThanOrEqual(style.clientHeight);
    // #172's readable floor is still met, and #207 snaps the size to the
    // Silkscreen 8 px grid (16 px, not the old off-grid 14 px).
    expect(style.fontSize).toBeGreaterThanOrEqual(16);
    expect(style.fontSize % 8).toBe(0);
    expect(box.width).toBeGreaterThanOrEqual(34);
    expect(box.height).toBeGreaterThanOrEqual(34);
}

test.describe('Numeric readouts use Silkscreen (#205)', () => {
    test('deck count uses the display font; attack counter and nope countdown use numeric', async ({
        page
    }) => {
        const requests = [];
        page.on('request', (request) => requests.push(request.url()));

        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

        // Deck count badge — display font since #213.
        await expectDisplayFont(page, '#deck-count');

        // Attack turn counter — make it visible ("⚔️ 2 turns remaining").
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.attackTurnsRemaining = 2;
            });
            window.UIRenderer.forceRender();
        });
        await expect(page.locator('#attack-turn-counter')).toBeVisible();
        await expectNumericFont(page, '.attack-turn-counter');

        // Nope countdown — "3s" inside the nope modal.
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.activeModal = 'nope-modal';
                state.modalData = {
                    nopeCountdown: 3,
                    nopeStack: [],
                    pendingAction: {description: 'Played Skip'},
                    eligiblePlayers: []
                };
            });
            window.UIRenderer.forceRender();
        });
        await expect(page.locator('#nope-countdown')).toBeVisible();
        await expect(page.locator('#nope-countdown')).toHaveText('3s');
        await expectNumericFont(page, '.nope-countdown');

        // Both self-hosted weights really load (no Google Fonts CDN below).
        expect(await isFontLoaded(page, NUMERIC_FONT, 700)).toBe(true);
        expect(await isFontLoaded(page, NUMERIC_FONT, 400)).toBe(true);
        // The deck count's display font loads at its semibold weight too.
        expect(await isFontLoaded(page, DISPLAY_FONT, 600)).toBe(true);
        const external = requests.filter((url) =>
            EXTERNAL_FONT_HOSTS.some((host) => url.includes(host))
        );
        expect(external).toEqual([]);
    });

    test('game-over stats values and setup player count use the numeric font', async ({page}) => {
        // Setup screen: the player-count readout is a bare digit readout.
        await gotoGame(page);
        await expectNumericFont(page, '#player-count-display');

        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.players.forEach((p) => {
                    if (!p.isHuman) p.isAlive = false;
                });
                state.gamePhase = 'game-over';
            });
            window.UIRenderer.forceRender();
        });
        await expect(page.locator('#game-over-screen')).toHaveClass(/screen--active/);
        await expect(page.locator('#stats-container .stats-card__value').first()).toBeVisible();
        await expectNumericFont(page, '.stats-card__value');
    });

    test('mixed text keeps the display font (no leak of the numeric font)', async ({page}) => {
        await setupControlledGame(page, {handCards: ['defuse', 'skip'], playerCount: 2});

        // Opponent card count: "5 cards" — prose, display font.
        const opponentFamily = await computedFontFamily(page, '.opponent-card-count');
        expect(firstFamily(opponentFamily)).toBe(DISPLAY_FONT.toLowerCase());

        // Defuse readout: "... cards to draw" — prose, display font.
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.activeModal = 'defuse-modal';
                state.modalData = {};
            });
            window.UIRenderer.forceRender();
        });
        const readoutFamily = await computedFontFamily(page, '.deck-picker .defuse-readout');
        expect(firstFamily(readoutFamily)).toBe(DISPLAY_FONT.toLowerCase());
    });

    test('desktop: a two-digit deck count fits the 36 px badge in the display font', async ({
        page
    }) => {
        await startThreePlayerGame(page);

        const badge = await readDeckBadge(page);
        expect(Number(badge.style.text)).toBeGreaterThan(20);
        expect(firstFamily(badge.style.fontFamily)).toBe(DISPLAY_FONT.toLowerCase());
        expectTwoDigitsFitBadge(badge);
    });

    test.describe('360 px phone viewport', () => {
        test.use({viewport: {width: 360, height: 740}});

        test('360 px: numeric readouts use Silkscreen and stay on-screen', async ({page}) => {
            await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

            await expectDisplayFont(page, '#deck-count');

            await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    state.attackTurnsRemaining = 3;
                });
                window.UIRenderer.forceRender();
            });
            await expect(page.locator('#attack-turn-counter')).toBeVisible();
            await expectNumericFont(page, '.attack-turn-counter');

            const badge = await readDeckBadge(page);
            expectTwoDigitsFitBadge(badge);
            expect(badge.box.x).toBeGreaterThanOrEqual(0);
            expect(badge.box.x + badge.box.width).toBeLessThanOrEqual(360);

            // The attack counter still fits the header row at 360 px.
            const counter = await page.locator('#attack-turn-counter').evaluate((el) => ({
                scrollWidth: el.scrollWidth,
                clientWidth: el.clientWidth,
                text: el.textContent.trim()
            }));
            expect(counter.text).toMatch(/3 turns remaining$/);
            expect(counter.scrollWidth).toBeLessThanOrEqual(counter.clientWidth + 1);
        });

        test('360 px: a two-digit deck count fits the 36 px badge in the display font', async ({
            page
        }) => {
            await startThreePlayerGame(page);

            const badge = await readDeckBadge(page);
            expect(Number(badge.style.text)).toBeGreaterThan(20);
            expect(firstFamily(badge.style.fontFamily)).toBe(DISPLAY_FONT.toLowerCase());
            expectTwoDigitsFitBadge(badge);
        });
    });
});
