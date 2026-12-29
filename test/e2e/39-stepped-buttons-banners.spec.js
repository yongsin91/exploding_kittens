// Issue #209 — buttons and banners get the stepped ("pixel-rounded") corner
// language that #203 gave the modals. Small chrome (buttons, toggles) uses a
// shallower 2-step stair (1/2 px) so a 32 px control keeps its face; large
// surfaces (header, action bar, opponent panels, log drawer) use the same
// 3-step 1/2/4 px stair as the modal family.
// Clipping is invisible to getComputedStyle on hidden elements, so every probe
// runs against real, laid-out chrome and uses document.elementFromPoint, the
// same technique as test/e2e/37-modal-stepped-corners.spec.js.

const {test, expect} = require('@playwright/test');
const {gotoGame, setupControlledGame} = require('./helpers');

// Depth of the 2-step button stair: 1 px + 2 px = 3 px.
const BUTTON_CUT_PX = 3;

/**
 * Computed clip-path plus hit-test probes around an element's top-left corner.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 * @param {number} cutInset - distance from the corner that the stair removes
 */
async function cornerGeometry(page, selector, cutInset) {
    return page
        .locator(selector)
        .first()
        .evaluate((el, inset) => {
            const rect = el.getBoundingClientRect();

            const hit = (x, y) => {
                const target = document.elementFromPoint(x, y);
                return {
                    tag: target ? target.tagName : null,
                    insideSelf: Boolean(target && (target === el || el.contains(target)))
                };
            };

            return {
                clipPath: getComputedStyle(el).clipPath,
                height: rect.height,
                width: rect.width,
                cutCorner: hit(rect.left + inset, rect.top + inset),
                insideCorner: hit(rect.left + inset + 5, rect.top + inset + 5),
                centre: hit(rect.left + rect.width / 2, rect.top + rect.height / 2)
            };
        }, cutInset);
}

/**
 * Assert an element carries a stepped clip and its corner is really cut.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 * @param {number} cutInset
 */
async function expectSteppedCorner(page, selector, cutInset) {
    const geometry = await cornerGeometry(page, selector, cutInset);

    expect(geometry.clipPath, `${selector} clip-path`).not.toBe('none');
    expect(geometry.clipPath, `${selector} clip-path`).toContain('polygon');

    // The stair cut is real: a point inside the bounding-box corner falls
    // through to whatever sits behind the element.
    expect(geometry.cutCorner.insideSelf, `${selector} cut corner`).toBe(false);

    // Past the stairs and at the centre the element is still hit.
    expect(geometry.insideCorner.insideSelf, `${selector} inside corner`).toBe(true);
    expect(geometry.centre.insideSelf, `${selector} centre`).toBe(true);

    return geometry;
}

test.describe('Stepped corners for buttons and banners (#209)', () => {
    test('draw button carries the shallow stair and its corner is cut', async ({page}) => {
        await setupControlledGame(page);

        const geometry = await expectSteppedCorner(page, '#draw-btn', 1);

        // A 32 px control keeps its full face; the stair only trims paint.
        expect(geometry.height).toBeGreaterThanOrEqual(32);
        expect(geometry.width).toBeGreaterThan(BUTTON_CUT_PX);
        expect(geometry.height).toBeGreaterThan(BUTTON_CUT_PX);
    });

    test('header log toggle shares the button stair', async ({page}) => {
        await setupControlledGame(page);

        const geometry = await expectSteppedCorner(page, '#log-toggle', 1);
        expect(geometry.height).toBeGreaterThanOrEqual(32);
    });

    test('sound toggle shares the button stair', async ({page}) => {
        await setupControlledGame(page);

        const geometry = await expectSteppedCorner(page, '#sound-toggle', 1);
        expect(geometry.height).toBeGreaterThanOrEqual(32);
    });

    test('game header carries the large stair and its corner is cut', async ({page}) => {
        await setupControlledGame(page);

        await expectSteppedCorner(page, '.game-header', 2);
    });

    test('opponent panel carries the large stair and its corner is cut', async ({page}) => {
        await setupControlledGame(page);

        await expectSteppedCorner(page, '.opponent-panel', 2);
    });

    test('cards, piles and form inputs stay square (un-clipped guard)', async ({page}) => {
        await setupControlledGame(page);

        const squares = await page
            .locator('#player-hand .card, .deck-pile, .discard-pile')
            .evaluateAll((els) =>
                els.map((el) => ({
                    selector: el.className,
                    clipPath: getComputedStyle(el).clipPath
                }))
            );

        expect(squares.length).toBeGreaterThanOrEqual(3);
        for (const entry of squares) {
            expect(entry.clipPath, `${entry.selector} clip-path`).toBe('none');
        }

        // Form inputs keep the hard rectangle too.
        await gotoGame(page);
        const inputClip = await page
            .locator('#player-count-slider, #ai-difficulty')
            .first()
            .evaluate((el) => getComputedStyle(el).clipPath);
        expect(inputClip).toBe('none');
    });

    test('360 px touch targets keep their hit area despite the corner cut', async ({page}) => {
        await page.setViewportSize({width: 360, height: 800});
        await setupControlledGame(page);

        for (const selector of ['#draw-btn', '#end-turn-btn', '#log-toggle', '#sound-toggle']) {
            const geometry = await cornerGeometry(page, selector, 1);
            expect(geometry.width, `${selector} width`).toBeGreaterThanOrEqual(32);
            expect(geometry.height, `${selector} height`).toBeGreaterThanOrEqual(32);
            expect(geometry.centre.insideSelf, `${selector} centre hit`).toBe(true);
        }
    });
});
