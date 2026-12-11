// E2E tests for settings persistence (Issue #25)
// Verifies setup config is saved to localStorage, restored on page load,
// and can be cleared via "Reset to Defaults" button.

const {test, expect} = require('@playwright/test');
const {BASE_URL} = require('./helpers');

const STORAGE_KEY = 'explodingKittens_settings';

test.describe('Settings Persistence', () => {
    test.beforeEach(async ({page}) => {
        // Start from a clean localStorage state
        await page.goto(BASE_URL);
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await page.waitForSelector('#setup-screen.screen--active');
    });

    test('default settings when no saved data', async ({page}) => {
        await expect(page.locator('#player-count-slider')).toHaveValue('2');
        await expect(page.locator('#player-count-display')).toHaveText('2');
        await expect(page.locator('#ai-difficulty')).toHaveValue('medium');
        await expect(page.locator('[data-mode="ai"]')).toHaveClass(/toggle-btn--active/);
        await expect(page.locator('#player-names-container input')).toHaveCount(2);
    });

    test('settings are saved to localStorage on form submit', async ({page}) => {
        // Change player count
        await page.locator('#player-count-slider').fill('4');
        await page.locator('#player-count-slider').dispatchEvent('change');

        // Switch to hotseat mode
        await page.locator('[data-mode="hotseat"]').click();

        // Start game (triggers save)
        await page.locator('#start-btn').click();
        await page.waitForSelector('#game-screen.screen--active');

        // Verify localStorage has saved settings
        const saved = await page.evaluate((key) => {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : null;
        }, STORAGE_KEY);

        expect(saved).not.toBeNull();
        expect(saved.playerCount).toBe(4);
        expect(saved.gameMode).toBe('hotseat');
    });

    test('saved settings are restored on page reload', async ({page}) => {
        // Set custom settings
        await page.locator('#player-count-slider').fill('3');
        await page.locator('#player-count-slider').dispatchEvent('change');
        await page.locator('#ai-difficulty').selectOption('hard');

        // Edit player names
        const inputs = page.locator('#player-names-container input');
        await inputs.nth(0).fill('Alice');
        await inputs.nth(1).fill('Bob');
        await inputs.nth(2).fill('Carol');

        // Submit form to save
        await page.locator('#start-btn').click();
        await page.waitForSelector('#game-screen.screen--active');

        // Reload page — should restore settings
        await page.reload();
        await page.waitForSelector('#setup-screen.screen--active');

        // Verify settings restored
        await expect(page.locator('#player-count-slider')).toHaveValue('3');
        await expect(page.locator('#player-count-display')).toHaveText('3');
        await expect(page.locator('#ai-difficulty')).toHaveValue('hard');
        await expect(page.locator('#player-names-container input')).toHaveCount(3);
        await expect(page.locator('#player-names-container input').nth(0)).toHaveValue('Alice');
        await expect(page.locator('#player-names-container input').nth(1)).toHaveValue('Bob');
        await expect(page.locator('#player-names-container input').nth(2)).toHaveValue('Carol');
    });

    test('hotseat mode is restored on page reload', async ({page}) => {
        // Switch to hotseat and set player count
        await page.locator('#player-count-slider').fill('4');
        await page.locator('#player-count-slider').dispatchEvent('change');
        await page.locator('[data-mode="hotseat"]').click();

        // Submit to save
        await page.locator('#start-btn').click();
        await page.waitForSelector('#game-screen.screen--active');

        // Reload
        await page.reload();
        await page.waitForSelector('#setup-screen.screen--active');

        // Verify hotseat mode restored
        await expect(page.locator('[data-mode="hotseat"]')).toHaveClass(/toggle-btn--active/);
        await expect(page.locator('[data-mode="ai"]')).not.toHaveClass(/toggle-btn--active/);
        await expect(page.locator('#player-count-slider')).toHaveValue('4');
        await expect(page.locator('#player-names-container input')).toHaveCount(4);
        // Difficulty selector should be disabled in hotseat
        await expect(page.locator('#ai-difficulty')).toBeDisabled();
    });

    test('reset to defaults clears localStorage and restores defaults', async ({page}) => {
        // Save non-default settings
        await page.locator('#player-count-slider').fill('5');
        await page.locator('#player-count-slider').dispatchEvent('change');
        await page.locator('#ai-difficulty').selectOption('hard');

        await page.locator('#start-btn').click();
        await page.waitForSelector('#game-screen.screen--active');

        // Reload to return to setup screen with saved settings
        await page.reload();
        await page.waitForSelector('#setup-screen.screen--active');

        // Verify settings were restored
        await expect(page.locator('#player-count-slider')).toHaveValue('5');
        await expect(page.locator('#ai-difficulty')).toHaveValue('hard');

        // Click reset to defaults
        await page.locator('#reset-defaults-btn').click();

        // Verify defaults restored
        await expect(page.locator('#player-count-slider')).toHaveValue('2');
        await expect(page.locator('#player-count-display')).toHaveText('2');
        await expect(page.locator('#ai-difficulty')).toHaveValue('medium');
        await expect(page.locator('[data-mode="ai"]')).toHaveClass(/toggle-btn--active/);
        await expect(page.locator('#player-names-container input')).toHaveCount(2);

        // Verify localStorage cleared
        const saved = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
        expect(saved).toBeNull();

        // Verify defaults persist after reload
        await page.reload();
        await page.waitForSelector('#setup-screen.screen--active');
        await expect(page.locator('#player-count-slider')).toHaveValue('2');
        await expect(page.locator('#ai-difficulty')).toHaveValue('medium');
    });

    test('reset to defaults button is visible on setup screen', async ({page}) => {
        const resetBtn = page.locator('#reset-defaults-btn');
        await expect(resetBtn).toBeVisible();
        await expect(resetBtn).toHaveText('Reset to Defaults');
    });
});
