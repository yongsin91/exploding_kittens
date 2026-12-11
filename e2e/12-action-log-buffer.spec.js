// Issue #22: Action log buffer — E2E tests
// Verifies the action log retains 50+ entries and is scrollable

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn} = require('./helpers');

test.describe('Action Log Buffer (Issue #22)', () => {
    test('action log retains more than 20 entries', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Push 30 log entries via GameState.logAction
        await page.evaluate(() => {
            for (let i = 0; i < 30; i++) {
                window.GameState.logAction({
                    type: 'test',
                    description: 'Test log entry ' + (i + 1),
                    playerName: 'TestPlayer'
                });
            }
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(300);

        // All 30 entries (plus any from game setup) should be rendered
        const entryCount = await page.locator('#action-log .log-entry').count();
        expect(entryCount).toBeGreaterThanOrEqual(30);
    });

    test('action log displays up to 50 most recent entries', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Push 60 log entries — only the last 50 should be rendered
        await page.evaluate(() => {
            for (let i = 0; i < 60; i++) {
                window.GameState.logAction({
                    type: 'test',
                    description: 'Entry ' + (i + 1),
                    playerName: 'TestPlayer'
                });
            }
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(300);

        const entries = page.locator('#action-log .log-entry');
        const count = await entries.count();

        // Should be capped at 50 (plus maybe a few from game setup, but not 60)
        expect(count).toBeLessThanOrEqual(50 + 5);
        expect(count).toBeGreaterThanOrEqual(50);

        // The first visible entry should be one of the later entries (not Entry 1)
        const firstText = await entries.first().textContent();
        expect(firstText).not.toMatch(/Entry 1\b/);
        expect(firstText).not.toMatch(/Entry 2\b/);
    });

    test('action log container is scrollable with many entries', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Push 50 log entries
        await page.evaluate(() => {
            for (let i = 0; i < 50; i++) {
                window.GameState.logAction({
                    type: 'test',
                    description: 'Scroll test entry ' + (i + 1),
                    playerName: 'TestPlayer'
                });
            }
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(300);

        // Container should have overflow-y: auto or scroll
        const overflowY = await page.evaluate(() => {
            const el = document.getElementById('action-log');
            return window.getComputedStyle(el).overflowY;
        });
        expect(['auto', 'scroll']).toContain(overflowY);

        // scrollHeight should be greater than clientHeight (content overflows)
        const dimensions = await page.evaluate(() => {
            const el = document.getElementById('action-log');
            return {
                scrollHeight: el.scrollHeight,
                clientHeight: el.clientHeight
            };
        });
        expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.clientHeight);
    });

    test('action log auto-scrolls to bottom when new entries arrive', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Push 50 entries to make the log scrollable
        await page.evaluate(() => {
            for (let i = 0; i < 50; i++) {
                window.GameState.logAction({
                    type: 'test',
                    description: 'Auto-scroll entry ' + (i + 1),
                    playerName: 'TestPlayer'
                });
            }
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(300);

        // After render, the log should be scrolled to the bottom
        const scrollInfo = await page.evaluate(() => {
            const el = document.getElementById('action-log');
            return {
                scrollTop: el.scrollTop,
                scrollHeight: el.scrollHeight,
                clientHeight: el.clientHeight
            };
        });

        // scrollTop + clientHeight should be at or very near scrollHeight
        expect(scrollInfo.scrollTop + scrollInfo.clientHeight).toBeGreaterThanOrEqual(
            scrollInfo.scrollHeight - 5
        );
    });

    test('user can scroll up to see older entries', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Push 50 entries with distinct markers
        await page.evaluate(() => {
            for (let i = 0; i < 50; i++) {
                window.GameState.logAction({
                    type: 'test',
                    description: 'UNIQUE_MARKER_' + (i + 1),
                    playerName: 'TestPlayer'
                });
            }
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(300);

        // Scroll to top
        await page.evaluate(() => {
            const el = document.getElementById('action-log');
            el.scrollTop = 0;
        });

        await page.waitForTimeout(200);

        // Verify we scrolled up (scrollTop should be near 0)
        const scrollTop = await page.evaluate(
            () => document.getElementById('action-log').scrollTop
        );
        expect(scrollTop).toBeLessThanOrEqual(5);

        // The last entry should still be in the DOM (just not visible)
        const lastEntry = page.locator('#action-log .log-entry').last();
        const lastText = await lastEntry.textContent();
        expect(lastText).toContain('UNIQUE_MARKER_50');
    });
});
