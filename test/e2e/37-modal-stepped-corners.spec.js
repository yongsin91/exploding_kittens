// Issue #203 — modal popups get stepped ("pixel-rounded") corners.
// The popup family (.modal-content, including .modal-content--small) is cut
// with a 3-step stair at each corner: 7 px deep (1 + 2 + 4 px), whole pixels,
// hard edges only. Clipping is invisible to getComputedStyle unless a real
// modal is on screen, so these tests open the nope prompt through a real game
// flow and probe the actual cut geometry with document.elementFromPoint.
// See test/e2e/31-chrome-theming.spec.js for the pixel-art chrome conventions.

const {test, expect} = require('@playwright/test');
const {setupControlledGame, gotoGame} = require('./helpers');

// Deepest point of the corner cut: steps of 1 px, 2 px and 4 px.
const CORNER_CUT_PX = 7;

const DISCARD_CARD_TYPES = [
    'exploding_kitten',
    'defuse',
    'nope',
    'attack',
    'skip',
    'favor',
    'shuffle',
    'see_the_future',
    'tacocat',
    'cattermelon',
    'hairy_potato_cat',
    'beard_cat',
    'rainbow_cat'
];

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
 * Fill the discard pile with one card of every type and open the discard
 * browser (the widest modal, and the one with a long scrollable list).
 * @param {import('@playwright/test').Page} page
 */
async function openDiscardBrowser(page) {
    await setupControlledGame(page);
    await page.evaluate((cardTypes) => {
        window.GameState.mutate(function (state) {
            state.discardPile = cardTypes.map(function (type, index) {
                const def = window.CARD_TYPES[type];
                return {
                    instanceId: 'stepped-corner-discard-' + index,
                    type: type,
                    emoji: def.emoji,
                    name: def.name,
                    cornerIcon: def.cornerIcon || null
                };
            });
            state.activeModal = 'discard-browser-modal';
            state.modalData = {};
        });
        window.UIRenderer.forceRender();
    }, DISCARD_CARD_TYPES);

    await expect(page.locator('#discard-browser-modal')).toHaveClass(/modal--active/);
    await expect(page.locator('#discard-cards .card')).toHaveCount(DISCARD_CARD_TYPES.length);
}

/**
 * Computed clip-path plus hit-test probes at the modal's top-left corner.
 * A point 2 px in from the bounding-box corner must fall outside the clipped
 * shape (backdrop), while points 5 px in and at the centre must still hit the
 * modal — proving the corner is genuinely cut, not merely square.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 */
async function cornerGeometry(page, selector) {
    return page
        .locator(selector)
        .first()
        .evaluate((el) => {
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();

            const hit = (x, y) => {
                const target = document.elementFromPoint(x, y);
                return {
                    tag: target ? target.tagName : null,
                    insideModal: Boolean(target && target.closest('.modal-content')),
                    onOverlay: Boolean(target && target.closest('.modal-overlay'))
                };
            };

            return {
                clipPath: style.clipPath,
                rect: {
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height,
                    right: rect.right,
                    bottom: rect.bottom
                },
                cutCorner: hit(rect.left + 2, rect.top + 2),
                insideCorner: hit(rect.left + 5, rect.top + 5),
                centre: hit(rect.left + rect.width / 2, rect.top + rect.height / 2)
            };
        });
}

test.describe('Modal stepped corners (#203)', () => {
    test('nope prompt is clipped to a stepped polygon and its corner is cut', async ({page}) => {
        await openNopeModal(page);

        const geometry = await cornerGeometry(page, '#nope-modal .modal-content');

        // The shared modal class now carries a non-rectangular clip.
        expect(geometry.clipPath).not.toBe('none');
        expect(geometry.clipPath).toContain('polygon');
        expect(geometry.rect.width).toBeGreaterThan(CORNER_CUT_PX);
        expect(geometry.rect.height).toBeGreaterThan(CORNER_CUT_PX);

        // Just outside the stair-cut corner the backdrop is the hit target...
        expect(geometry.cutCorner.insideModal).toBe(false);
        expect(geometry.cutCorner.onOverlay).toBe(true);

        // ...while past the stairs (and at the centre) the modal is still hit.
        expect(geometry.insideCorner.insideModal).toBe(true);
        expect(geometry.centre.insideModal).toBe(true);
    });

    test('every modal shares the stepped-corner clip, including the small variant', async ({
        page
    }) => {
        // All modal elements exist at once; computed style is available while
        // they are hidden, so one pass covers the whole family.
        await gotoGame(page);
        const modals = await page.locator('.modal-content').evaluateAll((els) =>
            els.map((el) => ({
                id: el.closest('.modal').id,
                clipPath: getComputedStyle(el).clipPath,
                small: el.classList.contains('modal-content--small')
            }))
        );

        expect(modals.length).toBeGreaterThanOrEqual(8);
        expect(modals.some((entry) => entry.small)).toBe(true);
        for (const entry of modals) {
            expect(entry.clipPath, `${entry.id} clip-path`).not.toBe('none');
            expect(entry.clipPath, `${entry.id} clip-path`).toContain('polygon');
        }
    });

    test('discard browser scrolls long lists inside the clipped modal', async ({page}) => {
        // Short viewport: the modal hits max-height and the body has to scroll.
        await page.setViewportSize({width: 1280, height: 480});
        await openDiscardBrowser(page);

        const scroller = page.locator('#discard-browser-modal .modal-body');
        const metrics = await scroller.evaluate((el) => ({
            overflowY: getComputedStyle(el).overflowY,
            scrollHeight: el.scrollHeight,
            clientHeight: el.clientHeight
        }));

        expect(metrics.overflowY).toBe('auto');
        expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);

        // The body really scrolls — the clip did not freeze the list.
        const scrollTop = await scroller.evaluate((el) => {
            el.scrollTop = el.scrollHeight;
            return el.scrollTop;
        });
        expect(scrollTop).toBeGreaterThan(0);

        // Mid-height at the modal's right edge (scrollbar gutter) is not cut
        // away by the stair corners.
        const sideProbe = await page
            .locator('#discard-browser-modal .modal-content')
            .evaluate((el) => {
                const rect = el.getBoundingClientRect();
                const target = document.elementFromPoint(
                    rect.right - 2,
                    rect.top + rect.height / 2
                );
                return {
                    insideModal: Boolean(target && target.closest('.modal-content')),
                    onOverlay: Boolean(target && target.closest('.modal-overlay'))
                };
            });
        expect(sideProbe.onOverlay).toBe(false);
        expect(sideProbe.insideModal).toBe(true);
    });

    test('small nope prompt stays 360 px clean with no touch-target loss', async ({page}) => {
        await page.setViewportSize({width: 360, height: 800});
        await openNopeModal(page);

        const geometry = await cornerGeometry(page, '#nope-modal .modal-content');
        expect(geometry.clipPath).toContain('polygon');
        expect(geometry.cutCorner.insideModal).toBe(false);

        const fits = await page.evaluate(() => {
            const modal = document.querySelector('#nope-modal .modal-content');
            const box = modal.getBoundingClientRect();
            return {
                left: box.left,
                right: box.right,
                viewport: window.innerWidth,
                documentWidth: document.documentElement.scrollWidth
            };
        });
        expect(fits.left).toBeGreaterThanOrEqual(0);
        expect(fits.right).toBeLessThanOrEqual(fits.viewport);
        expect(fits.documentWidth).toBeLessThanOrEqual(fits.viewport);

        const buttons = await page.locator('#nope-modal .modal-actions .btn').evaluateAll((els) =>
            els.map((el) => {
                const box = el.getBoundingClientRect();
                return {width: box.width, height: box.height, text: el.textContent.trim()};
            })
        );
        expect(buttons.length).toBe(2);
        for (const button of buttons) {
            expect(button.height, `${button.text} height`).toBeGreaterThanOrEqual(32);
            expect(button.width, `${button.text} width`).toBeGreaterThanOrEqual(32);
        }
    });
});
