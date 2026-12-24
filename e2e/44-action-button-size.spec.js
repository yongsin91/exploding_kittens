// Issue #227 — the primary action buttons (Draw Card / End Turn) are the most
// used controls in the game and must be prominently sized on desktop and
// mobile. The mobile media query used to shrink them below the touch floor
// (min-height: auto, padding: var(--spacing-sm)); these tests pin the larger
// treatment at both viewports.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

const ACTION_BUTTONS = ['#draw-btn', '#end-turn-btn'];

// Comfortable primary-action floor, above the 32 px touch-target discipline.
const MIN_ACTION_HEIGHT = 48;

/**
 * Computed and rendered sizing for every action button.
 * @param {import('@playwright/test').Page} page
 */
async function measureActionButtons(page) {
    const measurements = {};
    for (const selector of ACTION_BUTTONS) {
        measurements[selector] = await page.locator(selector).evaluate((el) => {
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            return {
                minHeight: style.minHeight,
                fontSize: parseFloat(style.fontSize),
                height: rect.height,
                width: rect.width,
                left: rect.left,
                right: rect.right
            };
        });
    }
    return measurements;
}

/**
 * Assert the buttons are comfortably tall and the page has no horizontal
 * overflow (360 px may wrap the buttons; it must not overflow sideways).
 * @param {import('@playwright/test').Page} page
 * @param {object} measurements
 * @param {number} viewportWidth
 */
function expectLargeActionButtons(measurements, viewportWidth) {
    for (const selector of ACTION_BUTTONS) {
        const m = measurements[selector];

        expect(
            Number.parseFloat(m.minHeight),
            `${selector} computed min-height`
        ).toBeGreaterThanOrEqual(MIN_ACTION_HEIGHT);
        expect(m.height, `${selector} bounding-box height`).toBeGreaterThanOrEqual(
            MIN_ACTION_HEIGHT
        );
        expect(m.fontSize, `${selector} font-size`).toBeGreaterThanOrEqual(16);

        // Buttons either sit side by side or wrap, but never leave the viewport.
        expect(m.left, `${selector} starts left of the viewport`).toBeGreaterThanOrEqual(-0.5);
        expect(m.right, `${selector} overflows the right edge`).toBeLessThanOrEqual(
            viewportWidth + 0.5
        );
    }
}

/**
 * Assert the document itself does not scroll horizontally.
 * @param {import('@playwright/test').Page} page
 */
async function expectNoHorizontalOverflow(page) {
    const overflow = await page.evaluate(() => {
        const doc = document.documentElement;
        return {
            scrollWidth: doc.scrollWidth,
            clientWidth: doc.clientWidth
        };
    });
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);
}

test.describe('Action button size (#227)', () => {
    test('desktop 1280 px: Draw Card and End Turn are at least 48 px tall', async ({page}) => {
        await page.setViewportSize({width: 1280, height: 800});
        await setupControlledGame(page);
        await page.evaluate(() => document.fonts.ready);

        expectLargeActionButtons(await measureActionButtons(page), 1280);
        await expectNoHorizontalOverflow(page);
    });

    test('360 px: Draw Card and End Turn keep the full-size treatment', async ({page}) => {
        await page.setViewportSize({width: 360, height: 800});
        await setupControlledGame(page);
        await page.evaluate(() => document.fonts.ready);

        expectLargeActionButtons(await measureActionButtons(page), 360);
        await expectNoHorizontalOverflow(page);
    });
});
