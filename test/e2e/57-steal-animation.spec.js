// Issue #280 — a card received through Favor or a cat combo flies from its
// source (the giver's panel or the discard pile) into the receiver's hand.
// The animation is cosmetic: the game state update is unchanged and the card
// still lands in the hand before the ghost element is removed.

const {test, expect} = require('@playwright/test');
const {setupControlledGame, dismissNopeIfPresent} = require('./helpers');

const ANIMATION = '.steal-card-animation';

async function waitForAnimationEnd(page) {
    await page.locator(ANIMATION).waitFor({state: 'detached', timeout: 4000});
}

test.describe('Steal animation (#280)', () => {
    test('Two of a Kind flies a card from the opponent panel into the hand', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'defuse', 'nope', 'skip'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle'],
            aiHandCards: ['skip', 'defuse', 'shuffle']
        });

        await page.locator('#player-hand .card[data-card-type="tacocat"]').first().click();

        const animationAppeared = page.waitForSelector(ANIMATION, {timeout: 8000});

        const comboCards = page.locator('#combo-card-selector .card');
        await comboCards.nth(0).click();
        await comboCards.nth(1).click();
        await page.locator('#combo-confirm-btn').click();
        await dismissNopeIfPresent(page);

        await animationAppeared;
        await waitForAnimationEnd(page);

        const state = await page.evaluate(() => {
            const current = window.GameState.getState();
            return {
                humanHand: current.players[0].hand.length,
                aiHand: current.players[1].hand.length
            };
        });
        // 5 - 2 combo cards + 1 stolen card; the AI lost one.
        expect(state.humanHand).toBe(4);
        expect(state.aiHand).toBe(2);
        await expect(page.locator('#player-hand .card')).toHaveCount(4);
    });

    test('Three of a Kind flies the named card from the opponent panel', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'tacocat', 'skip', 'attack'],
            aiHandCards: ['defuse', 'skip']
        });

        const stolenId = await page.evaluate(() => {
            const current = window.GameState.getState();
            const human = current.players.find((p) => p.isHuman);
            const ai = current.players.find((p) => p.isAI);
            const cats = human.hand.filter((c) => c.type === 'tacocat');
            const combo = window.Combo.detectCombo(cats);
            const result = window.Combo.resolveCombo(combo, human.id, ai.id, 'defuse');
            return result.stolenCard.instanceId;
        });

        await expect(page.locator(ANIMATION)).toHaveCount(1);
        await waitForAnimationEnd(page);

        await expect(
            page.locator(`#player-hand .card[data-instance-id="${stolenId}"]`)
        ).toHaveCount(1);
    });

    test('Five Different flies the picked card from the discard pile', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'cattermelon', 'hairy_potato_cat', 'beard_cat', 'rainbow_cat'],
            aiHandCards: ['skip']
        });

        const pickedId = 'discard-steal-card';
        await page.evaluate((id) => {
            window.GameState.mutate((state) => {
                state.discardPile.push({
                    instanceId: id,
                    type: 'shuffle',
                    emoji: '🌀',
                    name: 'Shuffle',
                    cornerIcon: null
                });
            });
            window.UIRenderer.forceRender();
            const current = window.GameState.getState();
            const human = current.players.find((p) => p.isHuman);
            window.Combo.pickFromDiscard(human.id, id);
        }, pickedId);

        await expect(page.locator(ANIMATION)).toHaveCount(1);
        await waitForAnimationEnd(page);

        await expect(
            page.locator(`#player-hand .card[data-instance-id="${pickedId}"]`)
        ).toHaveCount(1);
        await expect(
            page.locator(`#discard-pile .card[data-instance-id="${pickedId}"]`)
        ).toHaveCount(0);
    });

    test('Favor flies the given card from the opponent panel into the hand', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['favor', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor'],
            aiHandCards: ['tacocat', 'skip']
        });

        const animationAppeared = page.waitForSelector(ANIMATION, {timeout: 8000});
        await page.locator('#player-hand .card[data-card-type="favor"]').click();
        await animationAppeared;
        await waitForAnimationEnd(page);

        const state = await page.evaluate(() => {
            const current = window.GameState.getState();
            return {
                humanHand: current.players[0].hand.length,
                aiHand: current.players[1].hand.length
            };
        });
        // Played the Favor (-1) then received a card (+1); the AI gave one away.
        expect(state.humanHand).toBe(3);
        expect(state.aiHand).toBe(1);
        await expect(page.locator('#player-hand .card')).toHaveCount(3);
    });
});
