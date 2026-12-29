// Issue #281 — a one-line hint above Draw/End Turn states the best cat combo
// the current hand can form. It is informational only: the hint never selects
// cards or changes the combo flow.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

const HINT = '#combo-hint';
const HINT_TEXT = {
    two_of_a_kind: 'You can play a combo — 2 matching cats',
    three_of_a_kind: 'You can play a combo — 3 matching cats',
    five_different: 'You can play a combo — 5 different cats'
};

test.describe('Combo eligibility hint (#281)', () => {
    test('shows the pair hint when the hand holds two matching cats', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'skip', 'defuse', 'nope']
        });

        await expect(page.locator(HINT)).toBeVisible();
        await expect(page.locator(HINT)).toHaveText(HINT_TEXT.two_of_a_kind);
    });

    test('hides the hint when no combo is possible', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['skip', 'attack', 'favor', 'shuffle', 'see_the_future']
        });

        await expect(page.locator(HINT)).toBeHidden();
    });

    test('hides the hint during an AI turn', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'skip', 'defuse', 'nope']
        });

        await expect(page.locator(HINT)).toBeVisible();

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const aiIndex = state.players.findIndex((player) => player.isAI);
                state.currentPlayerIndex = aiIndex;
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator(HINT)).toBeHidden();
    });

    test('shows the three-of-a-kind hint above the pair hint', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'tacocat', 'skip', 'defuse']
        });

        await expect(page.locator(HINT)).toBeVisible();
        await expect(page.locator(HINT)).toHaveText(HINT_TEXT.three_of_a_kind);
    });

    test('shows the five-different hint above the lower tiers', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'cattermelon', 'hairy_potato_cat', 'beard_cat', 'rainbow_cat']
        });

        await expect(page.locator(HINT)).toBeVisible();
        await expect(page.locator(HINT)).toHaveText(HINT_TEXT.five_different);
    });

    test('refreshes the hint when the hand changes', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'skip', 'defuse', 'nope']
        });

        await expect(page.locator(HINT)).toHaveText(HINT_TEXT.two_of_a_kind);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const human = state.players.find((player) => player.isHuman);
                human.hand = human.hand.filter(function (card) {
                    return card.type !== 'tacocat';
                });
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator(HINT)).toBeHidden();
    });
});
