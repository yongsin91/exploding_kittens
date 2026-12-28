// M5-B: the setup screen points at the self-hosting guide, and the guide is
// served alongside the game (both the Playwright static server and the game
// server serve the repo root).

const {test, expect} = require('@playwright/test');
const {gotoGame} = require('./helpers');

test.describe('Self-hosting docs (M5-B)', () => {
    test('online panel links to a served SELF_HOSTING.md', async ({page}) => {
        await gotoGame(page);
        await page.locator('[data-mode="online"]').click();
        await page.waitForSelector('#online-panel:not(.hidden)');

        const guideLink = page.locator('#online-panel a[href="SELF_HOSTING.md"]');
        await expect(guideLink).toBeVisible();
        await expect(guideLink).toHaveText(/SELF_HOSTING\.md/);

        const response = await page.request.get('/SELF_HOSTING.md');
        expect(response.status()).toBe(200);
        expect(await response.text()).toContain('# Self-hosting Exploding Kittens');
    });
});
