// Regression test for Issue #4: Hard AI DECK_COMPOSITION lookup is broken
// DECK_COMPOSITION is an array of {type, count} objects, not an object keyed by type.
// The old code `window.DECK_COMPOSITION[type]` always returned undefined, making
// totalInDeck always 0 and the depletion check always false.
// This caused the Hard AI to fall through to the Medium path, which always returns 'defuse'.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn} = require('./helpers');

test.describe('Issue #4: Hard AI DECK_COMPOSITION lookup', () => {
    test('Hard AI names defuse when discard pile is empty (not depleted)', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai', aiDifficulty: 'hard'});
        await waitForHumanTurn(page);

        // Set AI difficulty explicitly and clear discard pile
        const namedType = await page.evaluate(() => {
            window.AI.setDifficulty('hard');
            window.GameState.mutate(function (state) {
                state.discardPile = [];
            });
            // Use player 1 (the AI player in a 2-player game)
            return window.AI.aiNameCardForThreeOfKind(1);
        });

        // defuse is the highest priority and not depleted, so Hard AI should name it
        expect(namedType).toBe('defuse');
    });

    test('Hard AI skips depleted defuse and names next available priority', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai', aiDifficulty: 'hard'});
        await waitForHumanTurn(page);

        // Put all 6 defuse cards in the discard pile, simulating full depletion
        const namedType = await page.evaluate(() => {
            window.AI.setDifficulty('hard');
            window.GameState.mutate(function (state) {
                state.discardPile = [];
                for (let i = 0; i < 6; i++) {
                    state.discardPile.push({
                        instanceId: 'discard-defuse-' + i,
                        type: 'defuse',
                        emoji: '🔧',
                        name: 'Defuse',
                        cornerIcon: null
                    });
                }
            });
            return window.AI.aiNameCardForThreeOfKind(1);
        });

        // defuse is depleted (6 in discard >= 6 total), so Hard AI should skip it.
        // The next matching priority type is 'attack' (count 4, none in discard).
        // NOTE: 'see_future' in the priorities list does not match 'see_the_future'
        // in DECK_COMPOSITION — that is a separate pre-existing bug (out of scope for #4).
        expect(namedType).toBe('attack');
    });

    test('Hard AI skips multiple depleted types and names next available', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai', aiDifficulty: 'hard'});
        await waitForHumanTurn(page);

        // Deplete defuse (6) and attack (4)
        const namedType = await page.evaluate(() => {
            window.AI.setDifficulty('hard');
            window.GameState.mutate(function (state) {
                state.discardPile = [];
                const depleted = [
                    {type: 'defuse', count: 6, emoji: '🔧', name: 'Defuse'},
                    {type: 'attack', count: 4, emoji: '⚡', name: 'Attack'}
                ];
                let id = 0;
                depleted.forEach(function (entry) {
                    for (let i = 0; i < entry.count; i++) {
                        state.discardPile.push({
                            instanceId: 'discard-' + id++,
                            type: entry.type,
                            emoji: entry.emoji,
                            name: entry.name,
                            cornerIcon: null
                        });
                    }
                });
            });
            return window.AI.aiNameCardForThreeOfKind(1);
        });

        // defuse and attack are both depleted; see_future has a type-name mismatch
        // (see_the_future in DECK_COMPOSITION), so it's always treated as depleted.
        // Next matching priority is skip (count 4, none in discard).
        expect(namedType).toBe('skip');
    });

    test('DECK_COMPOSITION is an array of {type, count} objects, not keyed by type', async ({
        page
    }) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai', aiDifficulty: 'hard'});
        await waitForHumanTurn(page);

        const compositionInfo = await page.evaluate(() => {
            const comp = window.DECK_COMPOSITION;
            return {
                isArray: Array.isArray(comp),
                // The old broken lookup: DECK_COMPOSITION['defuse'] should be undefined
                brokenLookup: comp['defuse'],
                // The correct lookup via .find()
                correctLookup: (comp.find((i) => i.type === 'defuse') || {}).count
            };
        });

        expect(compositionInfo.isArray).toBe(true);
        expect(compositionInfo.brokenLookup).toBeUndefined();
        expect(compositionInfo.correctLookup).toBe(6);
    });
});
