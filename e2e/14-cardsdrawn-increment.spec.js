// Issue #5: addCardToHand increments cardsDrawn for non-draw card additions
// Tests that cardsDrawn only increments on actual deck draws (TurnEngine.drawCard),
// not for favor transfers, combo steals, or five-different discard picks.

const {test, expect} = require('@playwright/test');
const {
    gotoGame,
    startGame,
    waitForHumanTurn,
    setupControlledGame,
    dismissNopeIfPresent,
    getGameState
} = require('./helpers');

test.describe('cardsDrawn stat (Issue #5)', () => {
    test('initial deal does not increment cardsDrawn', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // After game start, each player has 5 cards (4 dealt + 1 defuse),
        // but cardsDrawn should be 0 — initial dealing is not a "draw"
        const stats = await page.evaluate(() => {
            const state = window.GameState.getState();
            return state.players.map((p) => ({
                id: p.id,
                name: p.name,
                handLength: p.hand.length,
                cardsDrawn: p.stats.cardsDrawn
            }));
        });

        for (const p of stats) {
            expect(p.handLength).toBe(5);
            expect(p.cardsDrawn).toBe(0);
        }
    });

    test('TurnEngine.drawCard increments cardsDrawn by 1', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'attack', 'favor', 'shuffle', 'see_the_future'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle', 'skip']
        });

        const drawnBefore = await page.evaluate(() => {
            return window.GameState.getState().players[0].stats.cardsDrawn;
        });

        // Draw a card via TurnEngine
        const result = await page.evaluate(() => {
            return window.TurnEngine.drawCard(0);
        });

        expect(result.success).toBe(true);
        expect(result.card).toBeTruthy();

        const drawnAfter = await page.evaluate(() => {
            return window.GameState.getState().players[0].stats.cardsDrawn;
        });

        expect(drawnAfter).toBe(drawnBefore + 1);
    });

    test('addCardToHand does NOT increment cardsDrawn', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'attack', 'favor', 'shuffle', 'see_the_future'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle', 'skip']
        });

        const drawnBefore = await page.evaluate(() => {
            return window.GameState.getState().players[0].stats.cardsDrawn;
        });

        // Add a card directly via addCardToHand (simulates a transfer)
        const testCard = {
            instanceId: 'transfer-card-1',
            type: 'tacocat',
            emoji: '🌮',
            name: 'Tacocat',
            cornerIcon: 'taco'
        };
        const success = await page.evaluate((card) => {
            return window.Player.addCardToHand(0, card);
        }, testCard);

        expect(success).toBe(true);

        const drawnAfter = await page.evaluate(() => {
            return window.GameState.getState().players[0].stats.cardsDrawn;
        });

        // cardsDrawn should NOT have changed
        expect(drawnAfter).toBe(drawnBefore);
    });

    test('favor transfer does NOT increment cardsDrawn for requester', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['favor', 'defuse', 'nope', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle', 'skip']
        });

        const drawnBefore = await page.evaluate(() => {
            const state = window.GameState.getState();
            return {
                requester: state.players[0].stats.cardsDrawn,
                target: state.players[1].stats.cardsDrawn
            };
        });

        // Simulate a favor transfer: target gives a card to requester
        // Give the AI player a known card first
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.players[1].hand.push({
                    instanceId: 'favor-give-card',
                    type: 'tacocat',
                    emoji: '🌮',
                    name: 'Tacocat',
                    cornerIcon: 'taco'
                });
            });
        });

        // Perform the transfer: remove from target, add to requester
        await page.evaluate(() => {
            window.Player.removeCardFromHand(1, 'favor-give-card');
            const state = window.GameState.getState();
            const card = {
                instanceId: 'favor-give-card',
                type: 'tacocat',
                emoji: '🌮',
                name: 'Tacocat',
                cornerIcon: 'taco'
            };
            window.Player.addCardToHand(0, card);
        });

        const drawnAfter = await page.evaluate(() => {
            const state = window.GameState.getState();
            return {
                requester: state.players[0].stats.cardsDrawn,
                target: state.players[1].stats.cardsDrawn
            };
        });

        // Neither player's cardsDrawn should have changed
        expect(drawnAfter.requester).toBe(drawnBefore.requester);
        expect(drawnAfter.target).toBe(drawnBefore.target);
    });

    test('two-of-a-kind combo steal does NOT increment cardsDrawn', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['tacocat', 'tacocat', 'defuse', 'nope', 'skip'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle', 'skip']
        });

        const drawnBefore = await page.evaluate(() => {
            return window.GameState.getState().players[0].stats.cardsDrawn;
        });

        // Give the AI opponent a card to steal
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.players[1].hand.push({
                    instanceId: 'stealable-card',
                    type: 'skip',
                    emoji: '🚫',
                    name: 'Skip',
                    cornerIcon: 'skip'
                });
            });
        });

        // Simulate the combo steal transfer directly
        await page.evaluate(() => {
            window.Player.removeCardFromHand(1, 'stealable-card');
            window.Player.addCardToHand(0, {
                instanceId: 'stealable-card',
                type: 'skip',
                emoji: '🚫',
                name: 'Skip',
                cornerIcon: 'skip'
            });
        });

        const drawnAfter = await page.evaluate(() => {
            return window.GameState.getState().players[0].stats.cardsDrawn;
        });

        // cardsDrawn should NOT have changed from the steal
        expect(drawnAfter).toBe(drawnBefore);
    });

    test('five-different discard pick does NOT increment cardsDrawn', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'attack', 'favor', 'shuffle', 'see_the_future'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle', 'skip']
        });

        const drawnBefore = await page.evaluate(() => {
            return window.GameState.getState().players[0].stats.cardsDrawn;
        });

        // Put a card in the discard pile (simulating five-different scenario)
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.discardPile.push({
                    instanceId: 'discard-pick-card',
                    type: 'tacocat',
                    emoji: '🌮',
                    name: 'Tacocat',
                    cornerIcon: 'taco'
                });
            });
        });

        // Simulate picking from discard pile (five-different resolution)
        await page.evaluate(() => {
            const state = window.GameState.getState();
            const card = state.discardPile.find((c) => c.instanceId === 'discard-pick-card');
            if (card) {
                window.GameState.mutate(function (s) {
                    const idx = s.discardPile.findIndex(
                        (c) => c.instanceId === 'discard-pick-card'
                    );
                    if (idx !== -1) s.discardPile.splice(idx, 1);
                });
                window.Player.addCardToHand(0, card);
            }
        });

        const drawnAfter = await page.evaluate(() => {
            return window.GameState.getState().players[0].stats.cardsDrawn;
        });

        // cardsDrawn should NOT have changed from the discard pick
        expect(drawnAfter).toBe(drawnBefore);
    });

    test('drawing multiple cards increments cardsDrawn correctly', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'attack', 'favor', 'shuffle', 'see_the_future'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle', 'skip', 'tacocat', 'nope']
        });

        const drawnBefore = await page.evaluate(() => {
            return window.GameState.getState().players[0].stats.cardsDrawn;
        });

        // Draw 3 cards
        for (let i = 0; i < 3; i++) {
            await page.evaluate(() => {
                window.TurnEngine.drawCard(0);
            });
        }

        const drawnAfter = await page.evaluate(() => {
            return window.GameState.getState().players[0].stats.cardsDrawn;
        });

        expect(drawnAfter).toBe(drawnBefore + 3);
    });
});
