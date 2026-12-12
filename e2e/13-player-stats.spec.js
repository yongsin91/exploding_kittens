// Issue #21: Player stats tracked but never displayed
// Tests post-game stats screen showing each player's stats on game end

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn} = require('./helpers');

test.describe('Player Stats Display (Issue #21)', () => {
    test('stats container exists in game over screen DOM', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});

        const statsContainer = page.locator('#stats-container');
        await expect(statsContainer).toHaveCount(1);
    });

    test('stats cards are rendered when game ends (AI mode)', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Set known stats and trigger game over
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                // Set stats on the human player
                const human = state.players.find((p) => p.isHuman);
                if (human) {
                    human.stats.cardsPlayed = 5;
                    human.stats.cardsDrawn = 7;
                    human.stats.combosUsed = 1;
                    human.stats.nopesPlayed = 2;
                    human.stats.timesEliminated = 0;
                }
                // Kill all AI players (make human the winner)
                state.players.forEach((p) => {
                    if (!p.isHuman) {
                        p.isAlive = false;
                        p.stats.timesEliminated = 1;
                    }
                });
                state.gamePhase = 'game-over';
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator('#game-over-screen')).toHaveClass(/screen--active/, {
            timeout: 5000
        });

        // Stats container should have stat cards for each player
        const statsCards = page.locator('#stats-container .stats-card');
        await expect(statsCards).toHaveCount(2, {timeout: 5000});
    });

    test('stats cards display correct stat values', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const human = state.players.find((p) => p.isHuman);
                if (human) {
                    human.stats.cardsPlayed = 5;
                    human.stats.cardsDrawn = 7;
                    human.stats.combosUsed = 1;
                    human.stats.nopesPlayed = 2;
                    human.stats.timesEliminated = 0;
                }
                state.players.forEach((p) => {
                    if (!p.isHuman) p.isAlive = false;
                });
                state.gamePhase = 'game-over';
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator('#game-over-screen')).toHaveClass(/screen--active/, {
            timeout: 5000
        });

        // The winner (human) stats card should contain all five stat values
        const winnerCard = page.locator('#stats-container .stats-card--winner');
        await expect(winnerCard).toHaveCount(1);

        // Check that all five stat values are displayed
        const winnerCardText = await winnerCard.textContent();
        expect(winnerCardText).toContain('5'); // cardsPlayed
        expect(winnerCardText).toContain('7'); // cardsDrawn
        expect(winnerCardText).toContain('1'); // combosUsed
        expect(winnerCardText).toContain('2'); // nopesPlayed
        expect(winnerCardText).toContain('0'); // timesEliminated

        // Check stat labels are present
        expect(winnerCardText).toContain('Cards Played');
        expect(winnerCardText).toContain('Cards Drawn');
        expect(winnerCardText).toContain('Combos Used');
        expect(winnerCardText).toContain('Nopes Played');
        expect(winnerCardText).toContain('Eliminated');
    });

    test('stats cards show all five stat categories per player', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 3, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.players.forEach((p) => {
                    if (!p.isHuman) p.isAlive = false;
                });
                state.gamePhase = 'game-over';
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator('#game-over-screen')).toHaveClass(/screen--active/, {
            timeout: 5000
        });

        // 3 players = 3 stat cards
        const statsCards = page.locator('#stats-container .stats-card');
        await expect(statsCards).toHaveCount(3, {timeout: 5000});

        // Each card should have 5 stat items
        const statItems = page.locator('#stats-container .stats-card__item');
        const itemCount = await statItems.count();
        expect(itemCount).toBe(15); // 3 players * 5 stats
    });

    test('stats screen works in hot-seat mode', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'hotseat'});

        // Wait for game to stabilize
        await page.waitForTimeout(1000);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                // Kill player 1, keep player 0 alive as winner
                if (state.players[1]) {
                    state.players[1].isAlive = false;
                    state.players[1].stats.timesEliminated = 1;
                }
                state.gamePhase = 'game-over';
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator('#game-over-screen')).toHaveClass(/screen--active/, {
            timeout: 5000
        });

        // Should have 2 stat cards (both players)
        const statsCards = page.locator('#stats-container .stats-card');
        await expect(statsCards).toHaveCount(2, {timeout: 5000});

        // Winner card should be present
        const winnerCard = page.locator('#stats-container .stats-card--winner');
        await expect(winnerCard).toHaveCount(1);
    });

    test('Play Again button works after stats screen is shown', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.players.forEach((p) => {
                    if (!p.isHuman) p.isAlive = false;
                });
                state.gamePhase = 'game-over';
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator('#game-over-screen')).toHaveClass(/screen--active/, {
            timeout: 5000
        });

        // Verify stats are visible, then click Play Again
        await expect(page.locator('#stats-container .stats-card')).toHaveCount(2, {timeout: 5000});
        await page.locator('#play-again-btn').click();
        await page.waitForTimeout(1000);

        // Should be back at setup screen
        await expect(page.locator('#setup-screen')).toHaveClass(/screen--active/, {timeout: 5000});
        await expect(page.locator('#game-over-screen')).not.toHaveClass(/screen--active/);
    });

    test('opponent panels show brief stats summary during gameplay', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // The opponent panel should contain a stats summary element
        // After game start, cardsDrawn is 0 — initial deal is not a "draw"
        // (Issue #5: cardsDrawn only counts actual deck draws via drawCard)
        const statsEl = page.locator('.opponent-panel .opponent-stats');
        await expect(statsEl).toHaveCount(1, {timeout: 5000});
        const statsText = await statsEl.textContent();
        // Cards drawn should be 0 at game start (initial deal does not count)
        expect(statsText).toContain('0');
    });
});
