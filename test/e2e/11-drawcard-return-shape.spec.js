// Issue #29: drawCard return shape consistency
// Tests that TurnEngine.drawCard() always returns
// { success: boolean, card: Object|null, error: string|null }
// and that all callers can safely check result.success.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn, setupControlledGame} = require('./helpers');

test.describe('Issue #29: drawCard return shape', () => {
    test('successful draw returns { success: true, card: Object, error: null }', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'defuse', 'nope', 'attack', 'favor'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle']
        });

        const result = await page.evaluate(() => {
            const state = window.GameState.getState();
            const humanId = state.players.find((p) => p.isHuman).id;
            return window.TurnEngine.drawCard(humanId);
        });

        // Shape: all three fields present
        expect(result).toHaveProperty('success');
        expect(result).toHaveProperty('card');
        expect(result).toHaveProperty('error');

        // Success path
        expect(typeof result.success).toBe('boolean');
        expect(result.success).toBe(true);
        expect(result.card).not.toBeNull();
        expect(typeof result.card).toBe('object');
        expect(result.card.type).toBeTruthy();
        expect(result.error).toBeNull();
    });

    test('empty draw pile returns { success: false, card: null, error: string }', async ({
        page
    }) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'defuse', 'nope', 'attack', 'favor'],
            deckCards: ['skip'] // only 1 card in deck
        });

        // Draw the single card first to empty the pile
        await page.evaluate(() => {
            const state = window.GameState.getState();
            const humanId = state.players.find((p) => p.isHuman).id;
            window.TurnEngine.drawCard(humanId);
        });

        // Now draw from empty pile
        const result = await page.evaluate(() => {
            const state = window.GameState.getState();
            const humanId = state.players.find((p) => p.isHuman).id;
            return window.TurnEngine.drawCard(humanId);
        });

        // Shape: all three fields present
        expect(result).toHaveProperty('success');
        expect(result).toHaveProperty('card');
        expect(result).toHaveProperty('error');

        // Failure path
        expect(typeof result.success).toBe('boolean');
        expect(result.success).toBe(false);
        expect(result.card).toBeNull();
        expect(typeof result.error).toBe('string');
        expect(result.error.length).toBeGreaterThan(0);
    });

    test('invalid playerId returns { success: false, card: null, error: string }', async ({
        page
    }) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Pass a non-integer playerId
        const result = await page.evaluate(() => {
            return window.TurnEngine.drawCard('not-an-integer');
        });

        // Shape: all three fields present
        expect(result).toHaveProperty('success');
        expect(result).toHaveProperty('card');
        expect(result).toHaveProperty('error');

        // Failure path
        expect(typeof result.success).toBe('boolean');
        expect(result.success).toBe(false);
        expect(result.card).toBeNull();
        expect(typeof result.error).toBe('string');
        expect(result.error.length).toBeGreaterThan(0);
    });

    test('nonexistent player returns { success: false, card: null, error: string }', async ({
        page
    }) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Pass a valid integer that doesn't correspond to any player
        const result = await page.evaluate(() => {
            return window.TurnEngine.drawCard(999);
        });

        // Shape: all three fields present
        expect(result).toHaveProperty('success');
        expect(result).toHaveProperty('card');
        expect(result).toHaveProperty('error');

        // Failure path
        expect(typeof result.success).toBe('boolean');
        expect(result.success).toBe(false);
        expect(result.card).toBeNull();
        expect(typeof result.error).toBe('string');
        expect(result.error.length).toBeGreaterThan(0);
    });

    test('drawCard never returns null or undefined', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'defuse', 'nope', 'attack', 'favor'],
            deckCards: ['skip']
        });

        // Draw the single card to empty the pile
        await page.evaluate(() => {
            const state = window.GameState.getState();
            const humanId = state.players.find((p) => p.isHuman).id;
            window.TurnEngine.drawCard(humanId);
        });

        // Collect results from multiple failure paths
        const results = await page.evaluate(() => {
            return [
                window.TurnEngine.drawCard(null),
                window.TurnEngine.drawCard(undefined),
                window.TurnEngine.drawCard(-1),
                window.TurnEngine.drawCard(999)
            ];
        });

        // None should be null or undefined — all must be objects with 3 keys
        for (const r of results) {
            expect(r).not.toBeNull();
            expect(r).not.toBeUndefined();
            expect(typeof r).toBe('object');
            expect(r).toHaveProperty('success');
            expect(r).toHaveProperty('card');
            expect(r).toHaveProperty('error');
            expect(r.success).toBe(false);
            expect(r.card).toBeNull();
            expect(typeof r.error).toBe('string');
        }
    });
});
