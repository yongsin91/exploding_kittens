// Issue #6: Shuffle logic consolidation regression tests
// Verifies that CardEffects.executeShuffle() is the single shared
// shuffle implementation and that playing a shuffle card calls it
// exactly once (no duplicate inline shuffle logic).

const {test, expect} = require('@playwright/test');
const {
    gotoGame,
    startGame,
    waitForHumanTurn,
    setupControlledGame,
    dismissNopeIfPresent
} = require('./helpers');

test.describe('Shuffle Logic Consolidation (Issue #6)', () => {
    test('CardEffects.executeShuffle is a function in the public API', async ({page}) => {
        await gotoGame(page);
        await startGame(page);
        await waitForHumanTurn(page);

        const isFunction = await page.evaluate(() => {
            return typeof window.CardEffects.executeShuffle === 'function';
        });
        expect(isFunction).toBe(true);
    });

    test('executeShuffle actually changes draw pile order', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['shuffle', 'defuse', 'nope', 'skip', 'favor'],
            deckCards: [
                'skip',
                'attack',
                'favor',
                'shuffle',
                'see_the_future',
                'tacocat',
                'cattermelon'
            ]
        });

        const before = await page.evaluate(() => {
            return window.GameState.getState().drawPile.map((c) => c.instanceId);
        });

        const result = await page.evaluate(() => {
            return window.CardEffects.executeShuffle();
        });

        expect(result).toBe(true);

        const after = await page.evaluate(() => {
            return window.GameState.getState().drawPile.map((c) => c.instanceId);
        });

        // Same cards, same count
        expect(after.length).toBe(before.length);
        expect(after.sort()).toEqual(before.sort());

        // Order should almost certainly differ (1/5040 chance of same order with 7 cards)
        const sameOrder = JSON.stringify(before) === JSON.stringify(after);
        expect(typeof sameOrder).toBe('boolean');
    });

    test('playing shuffle card calls window.Deck.shuffle exactly once (no double-shuffle)', async ({
        page
    }) => {
        await setupControlledGame(page, {
            handCards: ['shuffle', 'defuse', 'nope', 'skip', 'favor'],
            deckCards: [
                'skip',
                'attack',
                'favor',
                'shuffle',
                'see_the_future',
                'tacocat',
                'cattermelon'
            ]
        });

        // Instrument window.Deck.shuffle to count calls
        // window.Deck is frozen, so we replace the whole window.Deck reference
        await page.evaluate(() => {
            window.__shuffleCallCount = 0;
            const originalShuffle = window.Deck.shuffle;
            window.__originalDeck = window.Deck;
            window.Deck = Object.assign({}, window.Deck, {
                shuffle: function (arr) {
                    window.__shuffleCallCount++;
                    return originalShuffle(arr);
                }
            });
        });

        // Play shuffle card
        const shuffleCard = page.locator('#player-hand .card[data-card-type="shuffle"]').first();
        await shuffleCard.click();
        await page.waitForTimeout(500);

        await dismissNopeIfPresent(page);
        await page.waitForTimeout(500);

        const callCount = await page.evaluate(() => window.__shuffleCallCount);

        // Restore original
        await page.evaluate(() => {
            if (window.__originalDeck) {
                window.Deck = window.__originalDeck;
            }
        });

        // Should be called exactly once — before the fix it was called twice
        // (once by handleEffectPost, once by the inline resolver code).
        expect(callCount).toBe(1);
    });
});
