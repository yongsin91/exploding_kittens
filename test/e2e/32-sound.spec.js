// Issue #187 — SFX triggers and the header mute toggle (phase 4 / #94).
// AudioContext must stay uncreated until a real user gesture, a played card
// must reach the sound manager without console errors, and the mute toggle
// must show and persist its state across a reload.

const {test, expect} = require('@playwright/test');
const {gotoGame, setupControlledGame} = require('./helpers');

/**
 * Install counters for AudioContext construction and buffer-source starts
 * before any page script runs.
 * @param {import('@playwright/test').Page} page
 */
async function installAudioSpy(page) {
    await page.addInitScript(() => {
        window.__audioContextCount = 0;
        window.__soundStartCount = 0;

        const Native = window.AudioContext || window.webkitAudioContext;
        if (typeof Native !== 'function') return;

        function Spy(...args) {
            window.__audioContextCount += 1;
            return new Native(...args);
        }
        Spy.prototype = Native.prototype;
        window.AudioContext = Spy;
        window.webkitAudioContext = Spy;

        const originalCreate = Native.prototype.createBufferSource;
        Native.prototype.createBufferSource = function () {
            const source = originalCreate.apply(this, arguments);
            const originalStart = source.start.bind(source);
            source.start = function () {
                window.__soundStartCount += 1;
                return originalStart.apply(source, arguments);
            };
            return source;
        };
    });
}

/**
 * Read both audio counters in one round trip.
 * @param {import('@playwright/test').Page} page
 */
async function audioCounters(page) {
    return page.evaluate(() => ({
        contexts: window.__audioContextCount,
        starts: window.__soundStartCount
    }));
}

test.describe('Issue #187 — sound triggers and mute toggle', () => {
    test('creates no AudioContext before a gesture and only one afterwards', async ({page}) => {
        await installAudioSpy(page);
        await gotoGame(page);

        expect((await audioCounters(page)).contexts).toBe(0);

        await page.locator('#start-btn').click();

        await expect
            .poll(async () => (await audioCounters(page)).contexts, {timeout: 5000})
            .toBe(1);

        await page.locator('#current-player-name').click();
        await page.waitForTimeout(200);

        expect((await audioCounters(page)).contexts).toBe(1);
    });

    test('playing a card reaches playback without console errors', async ({page}) => {
        await installAudioSpy(page);

        const errors = [];
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        page.on('pageerror', (error) => errors.push(error.message));

        await setupControlledGame(page, {
            handCards: ['skip', 'defuse', 'attack'],
            deckCards: ['nope', 'skip', 'attack'],
            aiHandCards: ['tacocat', 'skip']
        });

        await page.locator('#player-hand .card[data-card-type="skip"]').click();

        await expect
            .poll(async () => (await audioCounters(page)).starts, {timeout: 10000})
            .toBeGreaterThan(0);

        await page.waitForTimeout(300);

        expect(errors).toEqual([]);
    });

    test('mute toggle flips its label and aria state and survives a reload', async ({page}) => {
        await setupControlledGame(page);

        const toggle = page.locator('#sound-toggle');
        await expect(toggle).toBeVisible();
        await expect(toggle).toHaveText('Sound');
        await expect(toggle).toHaveAttribute('aria-pressed', 'false');

        await toggle.click();

        await expect(toggle).toHaveText('Muted');
        await expect(toggle).toHaveAttribute('aria-pressed', 'true');
        expect(await page.evaluate(() => localStorage.getItem('ek-sound-muted'))).toBe('true');

        await page.reload();
        await page.waitForSelector('#setup-screen.screen--active');
        await setupControlledGame(page);

        const restored = page.locator('#sound-toggle');
        await expect(restored).toHaveText('Muted');
        await expect(restored).toHaveAttribute('aria-pressed', 'true');

        await restored.click();

        await expect(restored).toHaveText('Sound');
        await expect(restored).toHaveAttribute('aria-pressed', 'false');
        expect(await page.evaluate(() => localStorage.getItem('ek-sound-muted'))).toBe('false');
    });
});
