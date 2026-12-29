const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn} = require('./helpers');

const DISPLAY_FONT = 'Pixelify Sans';
const EXTERNAL_FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

/**
 * Collect every request URL made by the page while a callback runs.
 * @param {import('@playwright/test').Page} page
 * @param {() => Promise<void>} action
 * @returns {Promise<string[]>}
 */
async function collectRequests(page, action) {
    const urls = [];
    const listener = (request) => urls.push(request.url());
    page.on('request', listener);
    try {
        await action();
        // Allow late (post-load) font/CSS requests to surface.
        await page.waitForTimeout(500);
    } finally {
        page.off('request', listener);
    }
    return urls;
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
 * Whether the self-hosted display font is actually loaded and usable.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<boolean>}
 */
async function isDisplayFontLoaded(page) {
    return page.evaluate(async (fontName) => {
        await document.fonts.ready;
        return document.fonts.check(`16px "${fontName}"`);
    }, DISPLAY_FONT);
}

test.describe('Self-hosted pixel display font', () => {
    test('setup screen uses the self-hosted display font, no CDN request', async ({page}) => {
        const requests = await collectRequests(page, async () => {
            await gotoGame(page);
        });

        // Heading/screen title uses the pixel display font.
        await expect.poll(() => computedFontFamily(page, '.setup-title')).toContain(DISPLAY_FONT);

        // #222 supersedes the old "body sans" rule: the pixel font is now the
        // constant game font, so body copy resolves to it as well.
        const bodyFont = await computedFontFamily(page, 'body');
        expect(bodyFont.toLowerCase()).toContain(DISPLAY_FONT.toLowerCase());

        // The font file is really loaded (self-hosted, not just declared).
        expect(await isDisplayFontLoaded(page)).toBe(true);

        // Nothing is fetched from Google Fonts / a CDN.
        const external = requests.filter((url) =>
            EXTERNAL_FONT_HOSTS.some((host) => url.includes(host))
        );
        expect(external).toEqual([]);
    });

    test('started game uses the display font for screen titles and card names', async ({page}) => {
        const requests = await collectRequests(page, async () => {
            await gotoGame(page);
            await startGame(page, {playerCount: 2, gameMode: 'ai'});
            await waitForHumanTurn(page);
        });

        // A screen/turn title.
        await expect
            .poll(() => computedFontFamily(page, '#current-player-name'))
            .toContain(DISPLAY_FONT);

        // Card names.
        await expect(page.locator('#player-hand .card-name').first()).toBeVisible();
        await expect
            .poll(() => computedFontFamily(page, '#player-hand .card-name'))
            .toContain(DISPLAY_FONT);

        // Buttons are part of the display-font set.
        await expect.poll(() => computedFontFamily(page, '#draw-btn')).toContain(DISPLAY_FONT);

        // #222: log/body text uses the constant display font too.
        const logFont = await computedFontFamily(page, '#action-log');
        expect(logFont.toLowerCase()).toContain(DISPLAY_FONT.toLowerCase());

        expect(await isDisplayFontLoaded(page)).toBe(true);

        const external = requests.filter((url) =>
            EXTERNAL_FONT_HOSTS.some((host) => url.includes(host))
        );
        expect(external).toEqual([]);
    });
});
