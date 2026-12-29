// Issue #20: Discard pile count badge
// Verifies the discard pile label shows a count of total cards and updates
// in real-time as cards are played to the discard pile.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, setupControlledGame, waitForHumanTurn} = require('./helpers');

test.describe('Issue #20 — Discard pile count badge', () => {
    test('discard label shows count of 0 at game start', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});

        const discardLabel = page.locator('#discard-label');
        await expect(discardLabel).toContainText('Discard (0)');
    });

    test('discard count updates after playing a card', async ({page}) => {
        // Give the human player a simple card to play
        await setupControlledGame(page, {
            handCards: ['skip', 'attack', 'favor', 'shuffle', 'see_the_future'],
            playerCount: 2,
            gameMode: 'ai'
        });

        // Verify initial count is 0
        const discardLabel = page.locator('#discard-label');
        await expect(discardLabel).toContainText('Discard (0)');

        // Play the first card (skip) by clicking it
        const firstCard = page.locator('#player-hand .card').first();
        await firstCard.click();
        await page.waitForTimeout(500);

        // Count should now be 1 (the played card goes to discard)
        // If a nope modal appears, dismiss it
        const nopeModal = page.locator('#nope-modal');
        const isNopeActive = await nopeModal
            .evaluate((el) => el.classList.contains('modal--active'))
            .catch(() => false);
        if (isNopeActive) {
            await page.locator('#nope-no-btn').click();
            await page.waitForTimeout(500);
        }

        await expect(discardLabel).toContainText('Discard (1)');
    });

    test('discard count reflects state when cards are added via game state', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'attack', 'favor', 'shuffle', 'see_the_future'],
            playerCount: 2,
            gameMode: 'ai'
        });

        const discardLabel = page.locator('#discard-label');

        // Verify starting at 0
        await expect(discardLabel).toContainText('Discard (0)');

        // Add 3 cards to the discard pile via game state mutation
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const types = ['skip', 'attack', 'favor'];
                types.forEach(function (type, i) {
                    const def = window.CARD_TYPES[type];
                    state.discardPile.push({
                        instanceId: 'discard-test-' + i,
                        type: type,
                        emoji: def.emoji,
                        name: def.name,
                        cornerIcon: def.cornerIcon || null
                    });
                });
            });
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(300);

        // Count should now be 3
        await expect(discardLabel).toContainText('Discard (3)');
    });
});
