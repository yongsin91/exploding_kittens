// Issue #178 — pixel-art chrome for modals and buttons (style guide §1–§3).
// Hard edges, 1 px palette borders, at most 2 px corners, no soft shadows and
// a flat translucent backdrop.

const {test, expect} = require('@playwright/test');
const {gotoGame, setupControlledGame} = require('./helpers');

const PALETTE = {
    outline: 'rgb(24, 20, 37)',
    surface: 'rgb(38, 43, 68)',
    primary: 'rgb(0, 153, 219)',
    danger: 'rgb(228, 59, 68)'
};

/**
 * Computed chrome values for the first element matching a selector.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 */
async function chrome(page, selector) {
    return page
        .locator(selector)
        .first()
        .evaluate((el) => {
            const style = getComputedStyle(el);
            return {
                borderStyle: style.borderTopStyle,
                borderWidth: style.borderTopWidth,
                borderColor: style.borderTopColor,
                borderRadius: parseFloat(style.borderTopLeftRadius),
                boxShadow: style.boxShadow,
                backgroundColor: style.backgroundColor,
                backgroundImage: style.backgroundImage,
                backdropFilter: style.backdropFilter,
                height: el.getBoundingClientRect().height
            };
        });
}

/**
 * Open the peek modal on a controlled game.
 * @param {import('@playwright/test').Page} page
 */
async function openPeekModal(page) {
    await setupControlledGame(page);
    await page.evaluate(() => {
        window.GameState.mutate((state) => {
            state.activeModal = 'peek-modal';
            state.modalData = {peekedCards: []};
        });
        window.UIRenderer.forceRender();
    });
    await expect(page.locator('#peek-modal')).toHaveClass(/modal--active/);
}

test.describe('Pixel-art chrome (#178)', () => {
    test('modal content, title and overlay are hard-edged palette chrome', async ({page}) => {
        await openPeekModal(page);

        const content = await chrome(page, '#peek-modal .modal-content');
        expect(content.borderStyle).toBe('solid');
        expect(content.borderWidth).toBe('1px');
        expect(content.borderColor).toBe(PALETTE.outline);
        expect(content.borderRadius).toBeLessThanOrEqual(2);
        expect(content.boxShadow).toBe('none');
        expect(content.backgroundColor).toBe(PALETTE.surface);

        const title = await chrome(page, '#peek-modal .modal-title');
        expect(title.borderStyle).toBe('solid');
        expect(title.borderWidth).toBe('1px');
        expect(title.borderColor).toBe(PALETTE.outline);
        expect(title.boxShadow).toBe('none');

        const overlay = await chrome(page, '#peek-modal .modal-overlay');
        expect(overlay.backgroundImage).toBe('none');
        expect(overlay.backdropFilter).toBe('none');
        expect(overlay.backgroundColor).toBe('rgba(24, 20, 37, 0.8)');
    });

    test('secondary and primary buttons use palette fills, hard edges and no shadow', async ({
        page
    }) => {
        await gotoGame(page);

        const primary = await chrome(page, '#start-btn');
        expect(primary.borderStyle).toBe('solid');
        expect(primary.borderWidth).toBe('1px');
        expect(primary.borderColor).toBe(PALETTE.outline);
        expect(primary.borderRadius).toBeLessThanOrEqual(2);
        expect(primary.boxShadow).toBe('none');
        expect(primary.backgroundColor).toBe(PALETTE.primary);

        await setupControlledGame(page);

        // The click that started the game can leave the cursor over the draw
        // button now that the action bar is larger (#227); park it and let the
        // hover transition settle before measuring the resting fill.
        await page.mouse.move(0, 0);
        await expect
            .poll(async () => (await chrome(page, '#draw-btn')).backgroundColor)
            .toBe(PALETTE.surface);

        const secondary = await chrome(page, '#draw-btn');
        expect(secondary.borderStyle).toBe('solid');
        expect(secondary.borderWidth).toBe('1px');
        expect(secondary.borderColor).toBe(PALETTE.outline);
        expect(secondary.borderRadius).toBeLessThanOrEqual(2);
        expect(secondary.boxShadow).toBe('none');
        expect(secondary.backgroundColor).toBe(PALETTE.surface);

        await page.locator('#draw-btn').hover();
        await expect
            .poll(async () => (await chrome(page, '#draw-btn')).backgroundColor)
            .not.toBe(secondary.backgroundColor);
        const hovered = await chrome(page, '#draw-btn');
        expect(hovered.boxShadow).toBe('none');

        const logToggle = await chrome(page, '#log-toggle');
        expect(logToggle.borderStyle).toBe('solid');
        expect(logToggle.borderRadius).toBeLessThanOrEqual(2);
        expect(logToggle.boxShadow).toBe('none');
        expect(logToggle.height).toBeGreaterThanOrEqual(32);
    });

    test('modal chrome fits a 360 px phone without overflow and keeps touch targets', async ({
        page
    }) => {
        await page.setViewportSize({width: 360, height: 800});
        await openPeekModal(page);

        const fits = await page.evaluate(() => {
            const modal = document.querySelector('#peek-modal .modal-content');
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

        const button = await chrome(page, '#peek-modal .modal-close');
        expect(button.height).toBeGreaterThanOrEqual(32);

        const logToggle = await chrome(page, '#log-toggle');
        expect(logToggle.height).toBeGreaterThanOrEqual(32);

        const danger = await chrome(page, '#nope-yes-btn');
        expect(danger.backgroundColor).toBe(PALETTE.danger);
        expect(danger.borderRadius).toBeLessThanOrEqual(2);
        expect(danger.boxShadow).toBe('none');
    });
});
