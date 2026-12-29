// Issue #214 — the card icon in a modal title needs a deliberate gap from the
// title text. #199 placed the 32×32 icon beside the wording with only
// --spacing-xs (4 px), which reads as missing padding. See
// test/e2e/35-modal-title-icons.spec.js for the icon conventions and
// test/e2e/34-modal-title-padding.spec.js for the title band.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

// The deliberate icon-to-text separation: --spacing-sm, 8 px at 1×.
const MIN_GAP = 8;

/**
 * Open each of the four icon-title modals through its real gameplay flow.
 * @type {Array<{id: string, open: (page: import('@playwright/test').Page) => Promise<void>}>}
 */
const MODAL_TITLES = [
    {
        id: 'peek-title',
        async open(page) {
            await setupControlledGame(page, {
                handCards: ['see_the_future', 'skip', 'defuse'],
                deckCards: ['skip', 'attack', 'favor', 'shuffle', 'nope'],
                aiHandCards: ['skip', 'defuse', 'tacocat']
            });
            await page.locator('#player-hand .card[data-card-type="see_the_future"]').click();
            await expect(page.locator('#peek-modal')).toHaveClass(/modal--active/, {
                timeout: 5000
            });
        }
    },
    {
        id: 'defuse-title',
        async open(page) {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['defuse', 'skip', 'favor'],
                deckCards: ['shuffle', 'skip', 'exploding_kitten']
            });
            await page.locator('#draw-btn').click();
            await expect(page.locator('#defuse-modal')).toHaveClass(/modal--active/, {
                timeout: 5000
            });
        }
    },
    {
        id: 'favor-target-title',
        async open(page) {
            // #173: 2-player games auto-target, so the modal needs 3 players.
            await setupControlledGame(page, {
                playerCount: 3,
                gameMode: 'ai',
                handCards: ['favor', 'skip', 'attack'],
                deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor'],
                aiHandCards: ['tacocat', 'skip']
            });
            await page.locator('#player-hand .card[data-card-type="favor"]').click();
            await expect(page.locator('#favor-target-modal')).toHaveClass(/modal--active/, {
                timeout: 5000
            });
        }
    },
    {
        id: 'nope-title',
        async open(page) {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['shuffle', 'defuse', 'nope', 'skip'],
                aiHandCards: ['nope', 'skip'],
                deckCards: ['skip', 'attack', 'favor', 'see_the_future', 'shuffle']
            });
            await page.locator('#player-hand .card[data-card-type="shuffle"]').click();
            await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/, {
                timeout: 5000
            });
        }
    }
];

/**
 * The modal content slides in with a scale animation; wait for it to settle so
 * the measured gap is the final 1× value.
 * @param {import('@playwright/test').Page} page
 */
async function waitForModalAnimation(page) {
    await page.waitForFunction(() => {
        const active = Array.from(document.querySelectorAll('.modal--active .modal-content'));
        return (
            active.length > 0 &&
            active.every((el) =>
                el.getAnimations().every((animation) => animation.playState === 'finished')
            )
        );
    });
}

/**
 * Measure the horizontal separation between the title icon and the wording,
 * plus the inset from the title band's left padding.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 */
async function gapMetrics(page, selector) {
    return page
        .locator(selector)
        .first()
        .evaluate((el) => {
            const style = getComputedStyle(el);
            const band = el.getBoundingClientRect();
            const icon = el.querySelector('img');
            const textEl = el.querySelector('.modal-title__text') || el;
            const iconBox = icon.getBoundingClientRect();
            const textBox = textEl.getBoundingClientRect();
            return {
                computedGap: parseFloat(style.gap),
                paddingLeft: parseFloat(style.paddingLeft),
                bandLeft: band.left,
                bandRight: band.right,
                iconLeft: iconBox.left,
                iconRight: iconBox.right,
                textLeft: textBox.left,
                textRight: textBox.right,
                gap: textBox.left - iconBox.right,
                iconInset: iconBox.left - band.left
            };
        });
}

test.describe('Modal title icon gap (#214)', () => {
    for (const modal of MODAL_TITLES) {
        test(`${modal.id} leaves a deliberate gap between icon and wording`, async ({page}) => {
            await modal.open(page);
            await waitForModalAnimation(page);

            const metrics = await gapMetrics(page, `#${modal.id}`);

            // The design token is at least 8 px, and the measured boxes agree:
            // no crowding of the icon against the first glyph.
            expect(metrics.computedGap).toBeGreaterThanOrEqual(MIN_GAP);
            expect(metrics.gap).toBeGreaterThanOrEqual(MIN_GAP);
            expect(metrics.gap).toBeLessThanOrEqual(metrics.computedGap + 1);

            // The icon still starts inside the #195 title band padding rather
            // than sitting on (or outside) the band border.
            expect(metrics.iconInset).toBeGreaterThanOrEqual(metrics.paddingLeft - 1);
            expect(metrics.iconInset).toBeGreaterThan(0);

            // The wording stays inside the band too.
            expect(metrics.textRight).toBeLessThan(metrics.bandRight);
        });
    }

    test('dynamic nope stack title keeps the icon gap', async ({page}) => {
        await MODAL_TITLES[3].open(page);
        await waitForModalAnimation(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.modalData = Object.assign({}, state.modalData, {
                    nopeStack: [{byPlayer: 1, card: 'nope'}]
                });
            });
            window.UIRenderer.forceRender();
        });

        const title = page.locator('#nope-title');
        await expect(title).toContainText('Nope Stack: 1 (CANCELLED)');

        const metrics = await gapMetrics(page, '#nope-title');
        expect(metrics.computedGap).toBeGreaterThanOrEqual(MIN_GAP);
        expect(metrics.gap).toBeGreaterThanOrEqual(MIN_GAP);
    });

    test('icon and wording keep the gap on a 360 px phone', async ({page}) => {
        await page.setViewportSize({width: 360, height: 800});
        await MODAL_TITLES[0].open(page);
        await waitForModalAnimation(page);

        const metrics = await gapMetrics(page, '#peek-title');
        expect(metrics.computedGap).toBeGreaterThanOrEqual(MIN_GAP);
        expect(metrics.gap).toBeGreaterThanOrEqual(MIN_GAP);

        const fits = await page.evaluate(() => {
            const modal = document.querySelector('#peek-modal .modal-content');
            const title = document.querySelector('#peek-title');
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
