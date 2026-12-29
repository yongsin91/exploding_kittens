// Task: AI Three-of-a-Kind Naming — Regression tests for issue #3
// Verifies that medium (and hard) AI does NOT always return "defuse"
// when naming a card for the Three of a Kind combo.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn} = require('./helpers');

test.describe('AI Three-of-a-Kind Naming (issue #3)', () => {
    test('medium AI does not always return defuse', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Set AI to medium and call aiNameCardForThreeOfKind many times.
        // With the fix, the medium AI randomizes among top non-depleted
        // priorities, so we should see more than one distinct result.
        const results = await page.evaluate(() => {
            window.AI.setDifficulty('medium');
            const seen = [];
            for (let i = 0; i < 50; i++) {
                seen.push(window.AI.aiNameCardForThreeOfKind(1));
            }
            return seen;
        });

        // Must produce more than one distinct card type (not always "defuse")
        const distinct = [...new Set(results)];
        expect(distinct.length).toBeGreaterThan(1);

        // "defuse" should not be the only result
        expect(distinct).not.toEqual(['defuse']);
    });

    test('medium AI avoids naming depleted card types', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Put ALL 6 defuses into the discard pile so none can remain in
        // opponents' hands. The medium AI should never name "defuse".
        const result = await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const def = window.CARD_TYPES['defuse'];
                state.discardPile = [];
                for (let i = 0; i < 6; i++) {
                    state.discardPile.push({
                        instanceId: 'discard-defuse-' + i,
                        type: 'defuse',
                        emoji: def.emoji,
                        name: def.name,
                        cornerIcon: def.cornerIcon || null
                    });
                }
            });

            window.AI.setDifficulty('medium');

            // Call multiple times — none should return "defuse"
            const results = [];
            for (let i = 0; i < 30; i++) {
                results.push(window.AI.aiNameCardForThreeOfKind(1));
            }
            return results;
        });

        // With all defuses depleted, medium AI must never name "defuse"
        for (const cardType of result) {
            expect(cardType).not.toBe('defuse');
        }
    });

    test('hard AI does not always return defuse', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // The hard AI picks the highest-priority non-depleted card.
        // With all defuses depleted it must skip defuse.
        const result = await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const def = window.CARD_TYPES['defuse'];
                state.discardPile = [];
                for (let i = 0; i < 6; i++) {
                    state.discardPile.push({
                        instanceId: 'discard-defuse-' + i,
                        type: 'defuse',
                        emoji: def.emoji,
                        name: def.name,
                        cornerIcon: def.cornerIcon || null
                    });
                }
            });

            window.AI.setDifficulty('hard');
            return window.AI.aiNameCardForThreeOfKind(1);
        });

        expect(result).not.toBe('defuse');
    });

    test('hard AI returns defuse when no defuses are depleted', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // With an empty discard pile, defuse is the highest-priority
        // non-depleted card — hard AI should name it.
        const result = await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.discardPile = [];
            });
            window.AI.setDifficulty('hard');
            return window.AI.aiNameCardForThreeOfKind(1);
        });

        expect(result).toBe('defuse');
    });

    test('easy AI returns a valid non-exploding-kitten card type', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        const result = await page.evaluate(() => {
            window.AI.setDifficulty('easy');
            return window.AI.aiNameCardForThreeOfKind(1);
        });

        const validTypes = await page.evaluate(() => {
            return Object.keys(window.CARD_TYPES).filter((t) => t !== 'exploding_kitten');
        });

        expect(validTypes).toContain(result);
    });
});
