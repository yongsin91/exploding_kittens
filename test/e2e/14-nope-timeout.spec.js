// Task 14: Nope Window Timeout Regression Tests
// Tests that the nope window auto-closes after NOPE_WINDOW_DURATION_MS
// and that a visual countdown timer is displayed. (Issue #8)

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn} = require('./helpers');

test.describe('Nope Window Timeout (Issue #8)', () => {
    test('nope window auto-closes after NOPE_WINDOW_DURATION_MS', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Shorten the nope window duration for faster testing (1500ms)
        await page.evaluate(() => {
            const config = {};
            for (const key of Object.keys(window.GAME_CONFIG)) {
                config[key] = window.GAME_CONFIG[key];
            }
            config.NOPE_WINDOW_DURATION_MS = 1500;
            window.GAME_CONFIG = Object.freeze(config);
        });

        // Give the human player a nope card so they are eligible to nope
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const human = state.players.find((p) => p.isHuman);
                if (human) {
                    human.hand = [
                        {
                            instanceId: 'test-nope-1',
                            type: 'nope',
                            emoji: '🚫',
                            name: 'Nope',
                            cornerIcon: null
                        }
                    ];
                }
            });
            window.UIRenderer.forceRender();
        });
        await page.waitForTimeout(200);

        // Open a nope window directly (simulates AI playing a nopeable card)
        await page.evaluate(() => {
            window._testResolverCalled = false;
            window.Nope.openNopeWindow({
                type: 'card',
                playerId: 1,
                cards: [
                    {
                        type: 'skip',
                        instanceId: 'test-skip-1',
                        emoji: '⏭️',
                        name: 'Skip',
                        cornerIcon: null
                    }
                ],
                description: 'AI plays Skip',
                resolver: () => {
                    window._testResolverCalled = true;
                }
            });
        });

        // Verify nope modal is open
        const nopeModal = page.locator('#nope-modal');
        await expect(nopeModal).toHaveClass(/modal--active/, {timeout: 2000});

        // Wait for the timeout to fire (1500ms + 2000ms buffer)
        await page.waitForTimeout(3500);

        // Verify nope modal auto-closed (action proceeded = "Let It Happen")
        await expect(nopeModal).not.toHaveClass(/modal--active/);

        // Verify the resolver was called (action proceeded)
        const resolverCalled = await page.evaluate(() => window._testResolverCalled);
        expect(resolverCalled).toBe(true);
    });

    test('visual countdown timer is displayed in nope modal', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Shorten the nope window duration for faster testing (2000ms)
        await page.evaluate(() => {
            const config = {};
            for (const key of Object.keys(window.GAME_CONFIG)) {
                config[key] = window.GAME_CONFIG[key];
            }
            config.NOPE_WINDOW_DURATION_MS = 2000;
            window.GAME_CONFIG = Object.freeze(config);
        });

        // Give the human player a nope card
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const human = state.players.find((p) => p.isHuman);
                if (human) {
                    human.hand = [
                        {
                            instanceId: 'test-nope-2',
                            type: 'nope',
                            emoji: '🚫',
                            name: 'Nope',
                            cornerIcon: null
                        }
                    ];
                }
            });
            window.UIRenderer.forceRender();
        });
        await page.waitForTimeout(200);

        // Open a nope window directly
        await page.evaluate(() => {
            window.Nope.openNopeWindow({
                type: 'card',
                playerId: 1,
                cards: [
                    {
                        type: 'shuffle',
                        instanceId: 'test-shuffle-1',
                        emoji: '🔀',
                        name: 'Shuffle',
                        cornerIcon: null
                    }
                ],
                description: 'AI plays Shuffle',
                resolver: () => {}
            });
        });

        // Verify nope modal is open
        const nopeModal = page.locator('#nope-modal');
        await expect(nopeModal).toHaveClass(/modal--active/, {timeout: 2000});

        // Verify countdown element exists and shows a number
        const countdownEl = page.locator('#nope-countdown');
        await expect(countdownEl).toBeVisible();
        const countdownText = await countdownEl.textContent();
        expect(countdownText).toMatch(/\d+s/);

        // Clean up — dismiss the nope window if still open
        await page.evaluate(() => {
            if (window.Nope && window.Nope.isNopeWindowActive()) {
                window.Nope.closeNopeWindow();
            }
        });
    });

    test('nope countdown element exists in DOM', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});

        // The countdown element should exist in the nope modal even before it opens
        const countdownEl = page.locator('#nope-countdown');
        await expect(countdownEl).toHaveAttribute('id', 'nope-countdown');
    });
});
