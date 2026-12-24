// Issue #201 — setup screen title responsiveness.
// A fixed-rem title overflows a zoomed (narrow CSS-px) viewport and the
// 100vh centred setup container clips it vertically. These tests use CSS-px
// viewports to stand in for browser zoom: 360 px is a phone / 150-200 % zoom
// on a desktop, 250 px is deeper zoom.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn} = require('./helpers');

/**
 * Measure the layout of a title and its surrounding containers.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 * @returns {Promise<object>}
 */
async function measureTitle(page, selector) {
    return page.evaluate((sel) => {
        const el = document.querySelector(sel);
        const container = el.parentElement;
        const doc = document.documentElement;
        const body = document.body;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return {
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
            fontSize: parseFloat(style.fontSize),
            whiteSpace: style.whiteSpace,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            documentScrollWidth: doc.scrollWidth,
            documentClientWidth: doc.clientWidth,
            bodyScrollWidth: body.scrollWidth,
            bodyClientWidth: body.clientWidth,
            containerScrollWidth: container.scrollWidth,
            containerClientWidth: container.clientWidth
        };
    }, selector);
}

/**
 * Assert an element's box fits inside the viewport and the document has no
 * horizontal overflow.
 * @param {object} m
 * @param {string} label
 */
function expectHorizontalFit(m, label) {
    expect(m.left, `${label}: element starts left of the viewport`).toBeGreaterThanOrEqual(-0.5);
    expect(m.right, `${label}: element overflows the right edge`).toBeLessThanOrEqual(
        m.viewportWidth + 0.5
    );

    // No horizontal overflow on the document, body or the containing panel.
    expect(m.documentScrollWidth, `${label}: document scrolls horizontally`).toBeLessThanOrEqual(
        m.documentClientWidth
    );
    expect(m.bodyScrollWidth, `${label}: body scrolls horizontally`).toBeLessThanOrEqual(
        m.bodyClientWidth
    );
    expect(
        m.containerScrollWidth,
        `${label}: container overflows horizontally`
    ).toBeLessThanOrEqual(m.containerClientWidth);
}

/**
 * Assert an element's box fits inside the viewport on both axes. Vertical
 * overflow is the 100vh centred-container clipping this issue is about; tall
 * content is allowed to scroll the page, but the title itself must be visible.
 * @param {object} m
 * @param {string} label
 */
function expectFits(m, label) {
    expectHorizontalFit(m, label);
    expect(m.top, `${label}: element is clipped above the viewport`).toBeGreaterThanOrEqual(-0.5);
    expect(m.bottom, `${label}: element overflows the bottom edge`).toBeLessThanOrEqual(
        m.viewportHeight + 0.5
    );
}

test.describe('Setup title at a 360 px phone viewport', () => {
    test.use({viewport: {width: 360, height: 640}});

    test('title and form fit without clipping', async ({page}) => {
        await gotoGame(page);
        await page.evaluate(() => document.fonts.ready);

        expectFits(await measureTitle(page, '.setup-title'), 'setup-title @360');
        expectHorizontalFit(await measureTitle(page, '.setup-form'), 'setup-form @360');
    });
});

test.describe('Setup title at a narrowed 250 px viewport (deep zoom)', () => {
    test.use({viewport: {width: 250, height: 400}});

    test('title and form fit without clipping', async ({page}) => {
        await gotoGame(page);
        await page.evaluate(() => document.fonts.ready);

        expectFits(await measureTitle(page, '.setup-title'), 'setup-title @250');
        expectHorizontalFit(await measureTitle(page, '.setup-form'), 'setup-form @250');
    });
});

test('setup title font-size scales down with the viewport', async ({page}) => {
    await gotoGame(page);
    await page.evaluate(() => document.fonts.ready);

    await page.setViewportSize({width: 1280, height: 800});
    const desktop = await measureTitle(page, '.setup-title');

    await page.setViewportSize({width: 360, height: 640});
    const phone = await measureTitle(page, '.setup-title');

    await page.setViewportSize({width: 250, height: 400});
    const zoomed = await measureTitle(page, '.setup-title');

    // The pixel display font stays, but its size is fluid instead of fixed.
    expect(phone.fontSize).toBeLessThan(desktop.fontSize);
    expect(zoomed.fontSize).toBeLessThan(phone.fontSize);
});

test.describe('Game-over title at a narrowed 250 px viewport', () => {
    test.use({viewport: {width: 250, height: 400}});

    test('game-over title fits without clipping', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.players.forEach(function (p) {
                    if (!p.isHuman) p.isAlive = false;
                });
                state.gamePhase = 'game-over';
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator('#game-over-screen')).toHaveClass(/screen--active/, {
            timeout: 5000
        });

        // Starting the game may have scrolled the short setup form; measure the
        // game-over screen from the top of the document.
        await page.evaluate(() => window.scrollTo(0, 0));

        expectFits(await measureTitle(page, '.game-over-title'), 'game-over-title @250');
    });
});
