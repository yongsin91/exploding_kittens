// Issue #195 — the modal title band needs horizontal breathing room.
// The title band (.modal-title) is shared by every modal, so the fix must be
// one consistent rule: text no longer starts on the band's border.
// See test/e2e/31-chrome-theming.spec.js for the pixel-art chrome conventions.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

/**
 * Open a real nope window: play an action vs AI in a 2-player game while the
 * AI holds a Nope card, so the nope prompt modal appears.
 * @param {import('@playwright/test').Page} page
 */
async function openNopeModal(page) {
    await setupControlledGame(page, {
        playerCount: 2,
        gameMode: 'ai',
        handCards: ['shuffle', 'defuse', 'nope', 'skip'],
        aiHandCards: ['nope', 'skip'],
        deckCards: ['skip', 'attack', 'favor', 'see_the_future', 'shuffle']
    });

    // Shuffle is nopeable and does not require a target.
    await page.locator('#player-hand .card[data-card-type="shuffle"]').click();
    await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/, {timeout: 5000});
}

/**
 * Computed horizontal padding plus the geometry of the title band and the
 * rendered text inside it.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 */
async function titleMetrics(page, selector) {
    return page
        .locator(selector)
        .first()
        .evaluate((el) => {
            const style = getComputedStyle(el);
            const band = el.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(el);
            const text = range.getBoundingClientRect();
            return {
                paddingLeft: parseFloat(style.paddingLeft),
                paddingRight: parseFloat(style.paddingRight),
                bandLeft: band.left,
                bandRight: band.right,
                textLeft: text.left,
                textRight: text.right,
                textWidth: text.width
            };
        });
}

test.describe('Modal title padding (#195)', () => {
    test('nope modal title text does not sit on the band border', async ({page}) => {
        await openNopeModal(page);

        const metrics = await titleMetrics(page, '#nope-title');

        // The title band must have real horizontal padding...
        expect(metrics.paddingLeft).toBeGreaterThan(0);
        expect(metrics.paddingRight).toBeGreaterThan(0);

        // ...and the rendered text must be clear of both band borders.
        expect(metrics.textLeft).toBeGreaterThan(metrics.bandLeft);
        expect(metrics.textRight).toBeLessThan(metrics.bandRight);
        expect(metrics.textLeft - metrics.bandLeft).toBeGreaterThanOrEqual(metrics.paddingLeft - 1);
        expect(metrics.bandRight - metrics.textRight).toBeGreaterThanOrEqual(
            metrics.paddingRight - 1
        );
    });

    test('every modal sharing .modal-title uses the same horizontal padding', async ({page}) => {
        await setupControlledGame(page);

        // All modals live in the DOM at once; computed style is available while
        // they are hidden, which lets one test cover the whole family.
        const paddings = await page.locator('.modal-title').evaluateAll((els) =>
            els.map((el) => {
                const style = getComputedStyle(el);
                return {
                    id: el.id,
                    left: parseFloat(style.paddingLeft),
                    right: parseFloat(style.paddingRight)
                };
            })
        );

        expect(paddings.length).toBeGreaterThanOrEqual(8);
        for (const entry of paddings) {
            expect(entry.left, `${entry.id} padding-left`).toBeGreaterThan(0);
            expect(entry.right, `${entry.id} padding-right`).toBeGreaterThan(0);
        }
        // Single rule for the family: identical left/right padding everywhere.
        const first = paddings[0];
        for (const entry of paddings) {
            expect(entry.left, `${entry.id} padding-left`).toBe(first.left);
            expect(entry.right, `${entry.id} padding-right`).toBe(first.right);
        }
    });

    test('nope modal title stays padded and inside the box on a 360 px phone', async ({page}) => {
        await page.setViewportSize({width: 360, height: 800});
        await openNopeModal(page);

        const metrics = await titleMetrics(page, '#nope-title');
        expect(metrics.paddingLeft).toBeGreaterThan(0);
        expect(metrics.paddingRight).toBeGreaterThan(0);
        expect(metrics.textLeft).toBeGreaterThan(metrics.bandLeft);
        expect(metrics.textRight).toBeLessThan(metrics.bandRight);

        const fits = await page.evaluate(() => {
            const modal = document.querySelector('#nope-modal .modal-content');
            const title = document.querySelector('#nope-title');
            const box = modal.getBoundingClientRect();
            return {
                left: box.left,
                right: box.right,
                viewport: window.innerWidth,
                documentWidth: document.documentElement.scrollWidth,
                titleOverflow: title.scrollWidth > title.clientWidth
            };
        });
        expect(fits.left).toBeGreaterThanOrEqual(0);
        expect(fits.right).toBeLessThanOrEqual(fits.viewport);
        expect(fits.documentWidth).toBeLessThanOrEqual(fits.viewport);
        expect(fits.titleOverflow).toBe(false);
    });
});
