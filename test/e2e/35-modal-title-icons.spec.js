// Issue #199 — modal titles use the cards' pixel icons, not legacy emoji.
// The four titles that carried pre-#90 emoji text (peek, defuse, favor-target,
// nope) now show the matching 32×32 manifest icon from assets/icons/ beside
// unchanged wording. See test/e2e/23-card-images.spec.js for the manifest art
// conventions and test/e2e/34-modal-title-padding.spec.js for the title band.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

// Astral pictographs (🔮 🔧 🎁) plus the BMP stopwatch glyph (⏱ U+23F1) that the
// old titles used. The emoji-presentation selector (U+FE0F) is checked
// separately because lint flags it inside a character class.
const TITLE_EMOJI = /[\u{1F000}-\u{1FAFF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}]/u;
const VARIATION_SELECTOR = /\uFE0F/;

/**
 * Open each of the four modals through its real gameplay flow, returning a
 * getter for the title id. Each entry seeds only the cards it needs so no
 * stray nope window interferes.
 * @type {Array<{id: string, type: string, open: (page: import('@playwright/test').Page) => Promise<void>}>}
 */
const MODAL_TITLES = [
    {
        id: 'peek-title',
        type: 'see_the_future',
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
        type: 'defuse',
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
        type: 'favor',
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
        type: 'nope',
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
 * geometry assertions measure the final 1× pixel scale.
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
 * Read the title icon and text geometry for a modal title id.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 */
async function titleInfo(page, selector) {
    return page
        .locator(selector)
        .first()
        .evaluate((el) => {
            const icon = el.querySelector('img');
            const iconStyle = icon ? getComputedStyle(icon) : null;
            const iconBox = icon ? icon.getBoundingClientRect() : null;
            // Measure the wording itself (the wrapped span), not the whole
            // heading, so the vertical-centre assertion is meaningful.
            const textEl = el.querySelector('.modal-title__text') || el;
            const textBox = textEl.getBoundingClientRect();
            return {
                text: el.textContent,
                iconCount: el.querySelectorAll('img').length,
                src: icon && icon.getAttribute('src'),
                alt: icon && icon.getAttribute('alt'),
                width: icon && icon.getAttribute('width'),
                height: icon && icon.getAttribute('height'),
                rendering: iconStyle && iconStyle.imageRendering,
                iconWidth: iconBox && iconBox.width,
                iconHeight: iconBox && iconBox.height,
                iconTop: iconBox && iconBox.top,
                iconBottom: iconBox && iconBox.bottom,
                textTop: textBox.top,
                textBottom: textBox.bottom
            };
        });
}

test.describe('Modal title icons (#199)', () => {
    for (const modal of MODAL_TITLES) {
        test(`${modal.id} shows the ${modal.type} manifest icon instead of emoji`, async ({
            page
        }) => {
            await modal.open(page);
            await waitForModalAnimation(page);

            const info = await titleInfo(page, `#${modal.id}`);

            // Exactly one decorative icon, sourced from the card manifest.
            expect(info.iconCount).toBe(1);
            expect(info.src).toBe(`assets/icons/${modal.type}.png`);
            expect(info.alt).toBe('');
            expect(info.width).toBe('32');
            expect(info.height).toBe('32');
            expect(info.rendering).toBe('pixelated');

            // 32 px at 1× — no fractional scaling of pixel art.
            expect(info.iconWidth).toBe(32);
            expect(info.iconHeight).toBe(32);

            // No emoji left in the visible title text.
            expect(info.text).not.toMatch(TITLE_EMOJI);
            expect(info.text).not.toMatch(VARIATION_SELECTOR);
            expect(info.text).not.toMatch(VARIATION_SELECTOR);
            expect(info.text.trim().length).toBeGreaterThan(0);

            // The icon is vertically centred with the title text.
            const iconMid = (info.iconTop + info.iconBottom) / 2;
            const textMid = (info.textTop + info.textBottom) / 2;
            expect(Math.abs(iconMid - textMid)).toBeLessThanOrEqual(2);
        });
    }

    test('dynamic nope stack title keeps the icon and drops the emoji', async ({page}) => {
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

        const info = await titleInfo(page, '#nope-title');
        expect(info.iconCount).toBe(1);
        expect(info.src).toBe('assets/icons/nope.png');
        expect(info.text).not.toMatch(TITLE_EMOJI);
        expect(info.text).not.toMatch(VARIATION_SELECTOR);
    });

    test('titles with no matching card keep their text-only layout', async ({page}) => {
        await setupControlledGame(page);

        const plain = await page.evaluate(() => {
            const ids = [
                'discard-browser-title',
                'combo-title',
                'favor-give-title',
                'three-kind-title'
            ];
            return ids
                .map((id) => {
                    const el = document.getElementById(id);
                    return el && {id: id, iconCount: el.querySelectorAll('img').length};
                })
                .filter(Boolean);
        });

        expect(plain.length).toBeGreaterThan(0);
        for (const entry of plain) {
            expect(entry.iconCount, `${entry.id} icon count`).toBe(0);
        }
    });

    test('modal title icons fit a 360 px phone without overflow', async ({page}) => {
        await page.setViewportSize({width: 360, height: 800});
        await MODAL_TITLES[3].open(page);
        await waitForModalAnimation(page);

        const fits = await page.evaluate(() => {
            const modal = document.querySelector('#nope-modal .modal-content');
            const title = document.querySelector('#nope-title');
            const icon = title.querySelector('img');
            const box = modal.getBoundingClientRect();
            return {
                left: box.left,
                right: box.right,
                viewport: window.innerWidth,
                documentWidth: document.documentElement.scrollWidth,
                titleOverflow: title.scrollWidth > title.clientWidth,
                iconWidth: icon && icon.getBoundingClientRect().width
            };
        });

        expect(fits.iconWidth).toBe(32);
        expect(fits.left).toBeGreaterThanOrEqual(0);
        expect(fits.right).toBeLessThanOrEqual(fits.viewport);
        expect(fits.documentWidth).toBeLessThanOrEqual(fits.viewport);
        expect(fits.titleOverflow).toBe(false);
    });
});
