const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

test.describe('AI defuse modal', () => {
    test('AI draws EK with Defuse: defuse modal does NOT appear', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['skip', 'tacocat', 'shuffle'],
            deckCards: ['shuffle', 'see_the_future', 'exploding_kitten']
        });

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const make = (type, i) => ({
                    instanceId: 'ai-card-' + i,
                    type: type,
                    emoji: window.CARD_TYPES[type].emoji,
                    name: window.CARD_TYPES[type].name,
                    cornerIcon: window.CARD_TYPES[type].cornerIcon || null
                });
                state.players[1].hand = [make('defuse', 0), make('tacocat', 1)];
                state.currentPlayerIndex = 1;
                state.turnPhase = 'action';
                state.cardsPlayed = [];
                state.activeModal = null;
                state.nopeWindowActive = false;
            });
            window.UIRenderer.forceRender();
        });

        const deckLengthBefore = await page.evaluate(
            () => window.GameState.getState().drawPile.length
        );

        await page.evaluate(() => window.AIController.executeAIDraw(1));
        await page.waitForTimeout(1000);

        const result = await page.evaluate(() => {
            const s = window.GameState.getState();
            return {
                activeModal: s.activeModal,
                turnPhase: s.turnPhase,
                defuseModalActive: document
                    .querySelector('#defuse-modal')
                    .classList.contains('modal--active')
            };
        });

        expect(result.activeModal).not.toBe('defuse-modal');
        expect(result.defuseModalActive).toBe(false);

        const deckLengthAfter = await page.evaluate(
            () => window.GameState.getState().drawPile.length
        );
        expect(deckLengthAfter).toBe(deckLengthBefore);
    });

    test('Human draws EK with Defuse: defuse modal DOES appear', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['defuse', 'skip', 'favor'],
            deckCards: ['shuffle', 'see_the_future', 'skip', 'exploding_kitten']
        });

        await page.locator('#draw-btn').click();
        await page.waitForTimeout(500);

        await expect(page.locator('#defuse-modal')).toHaveClass(/modal--active/);

        const state = await page.evaluate(() => ({
            activeModal: window.GameState.getState().activeModal,
            turnPhase: window.GameState.getState().turnPhase
        }));
        expect(state.activeModal).toBe('defuse-modal');
        expect(state.turnPhase).toBe('defuse-placement');
    });

    test('AI draws EK with Defuse: EK placed back in deck at AI-chosen position', async ({
        page
    }) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['skip', 'tacocat', 'shuffle'],
            deckCards: ['shuffle', 'see_the_future', 'exploding_kitten']
        });

        const deckHasEKBefore = await page.evaluate(() =>
            window.GameState.getState().drawPile.some((c) => c.type === 'exploding_kitten')
        );
        expect(deckHasEKBefore).toBe(true);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const make = (type, i) => ({
                    instanceId: 'ai-card-' + i,
                    type: type,
                    emoji: window.CARD_TYPES[type].emoji,
                    name: window.CARD_TYPES[type].name,
                    cornerIcon: window.CARD_TYPES[type].cornerIcon || null
                });
                state.players[1].hand = [make('defuse', 0), make('tacocat', 1)];
                state.currentPlayerIndex = 1;
                state.turnPhase = 'action';
                state.cardsPlayed = [];
                state.activeModal = null;
                state.nopeWindowActive = false;
            });
            window.UIRenderer.forceRender();
        });

        const aiHandBefore = await page.evaluate(
            () => window.GameState.getState().players[1].hand.length
        );
        const discardBefore = await page.evaluate(
            () => window.GameState.getState().discardPile.length
        );

        await page.evaluate(() => window.AIController.executeAIDraw(1));
        await page.waitForTimeout(1500);

        const result = await page.evaluate(() => {
            const s = window.GameState.getState();
            return {
                deckLength: s.drawPile.length,
                deckHasEK: s.drawPile.some((c) => c.type === 'exploding_kitten'),
                aiHandLength: s.players[1].hand.length,
                aiIsAlive: s.players[1].isAlive,
                discardLength: s.discardPile.length,
                discardHasDefuse: s.discardPile.some((c) => c.type === 'defuse'),
                log: s.actionLog.map((e) => e.description)
            };
        });

        expect(result.aiIsAlive).toBe(true);
        expect(result.deckHasEK).toBe(true);
        expect(result.aiHandLength).toBe(aiHandBefore - 1);
        expect(result.discardLength).toBe(discardBefore + 1);
        expect(result.discardHasDefuse).toBe(true);
        expect(result.log.some((d) => d.indexOf('defused') !== -1)).toBe(true);
    });
});
