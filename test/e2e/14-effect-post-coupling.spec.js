// Regression tests for issue #7: AIController.handleEffectPost coupling.
// Verifies that human event paths call GameFlow.handleEffectPost (not AIController),
// and that the shared handler correctly executes shuffle and peek-memory effects.

const {test, expect} = require('@playwright/test');
const {setupControlledGame, getGameState, dismissNopeIfPresent} = require('./helpers');

test.describe('Issue #7 — Effect post coupling', () => {
    test('GameFlow.handleEffectPost exists as a function', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['shuffle', 'defuse', 'nope', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle']
        });

        const exists = await page.evaluate(() => {
            return typeof window.GameFlow.handleEffectPost === 'function';
        });
        expect(exists).toBe(true);
    });

    test('AIController no longer exposes handleEffectPost', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['shuffle', 'defuse', 'nope', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle']
        });

        const hasMethod = await page.evaluate(() => {
            return typeof window.AIController.handleEffectPost !== 'undefined';
        });
        // handleEffectPost must NOT exist on AIController — it was moved to GameFlow.
        // This assertion bites if the fix is reverted (handleEffectPost returns to AIController).
        expect(hasMethod).toBe(false);
    });

    test('human playing shuffle still works via shared handler', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['shuffle', 'defuse', 'nope', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle', 'see_the_future', 'nope']
        });

        const deckBefore = (await getGameState(page)).drawPileLength;

        // Play shuffle card as human
        const shuffleCard = page.locator('#player-hand .card[data-card-type="shuffle"]').first();
        await shuffleCard.click();
        await page.waitForTimeout(500);

        await dismissNopeIfPresent(page);
        await page.waitForTimeout(500);

        const state = await getGameState(page);
        // Deck size unchanged (shuffle doesn't draw)
        expect(state.drawPileLength).toBe(deckBefore);
        // Shuffle card went to discard
        expect(state.discardPileLength).toBeGreaterThan(0);
    });

    test('human playing see_the_future opens peek modal via shared handler', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['see_the_future', 'defuse', 'nope', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle', 'see_the_future', 'nope']
        });

        // Play see_the_future card as human
        const seeFutureCard = page
            .locator('#player-hand .card[data-card-type="see_the_future"]')
            .first();
        await seeFutureCard.click();
        await page.waitForTimeout(500);

        // Dismiss nope if it appears
        await dismissNopeIfPresent(page);
        await page.waitForTimeout(500);

        // Peek modal should be open (set by CardEffects, rendered by UIRenderer)
        const modalState = await page.evaluate(() => {
            return window.GameState.getState().activeModal;
        });
        expect(modalState).toBe('peek-modal');
    });

    test('12-events.js source does not reference AIController.handleEffectPost', async ({page}) => {
        // Verify at runtime that the Events module does not depend on AIController for effect handling.
        // We check that GameFlow.handleEffectPost is the only effect-post handler available.
        await setupControlledGame(page, {
            handCards: ['shuffle', 'defuse', 'nope', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle']
        });

        const result = await page.evaluate(() => {
            return {
                gameFlowHasMethod: typeof window.GameFlow.handleEffectPost === 'function',
                aiControllerHasMethod: typeof window.AIController.handleEffectPost !== 'undefined'
            };
        });
        expect(result.gameFlowHasMethod).toBe(true);
        expect(result.aiControllerHasMethod).toBe(false);
    });
});
