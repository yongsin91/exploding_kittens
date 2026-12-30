// Issue #299 — the combo-eligibility hint is interactive: hovering previews a
// glow on the exact card instances that make up the best combo, and clicking
// toggles that glow persistently. The highlight is local to the viewer.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

const HINT = '#combo-hint';
const HIGHLIGHTED = '#player-hand .card.card--combo-candidate';

async function getHighlightedIds(page) {
    return page.locator(HIGHLIGHTED).evaluateAll((els) => els.map((el) => el.dataset.instanceId));
}

test.describe('Combo hint highlight (#299)', () => {
    test('hovering the hint glows exactly the cards that form the pair', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'skip', 'defuse', 'nope']
        });

        await expect(page.locator(HINT)).toBeVisible();
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(0);

        await page.locator(HINT).hover();

        await expect(page.locator(HIGHLIGHTED)).toHaveCount(2);
        expect(await getHighlightedIds(page)).toEqual(['test-card-0', 'test-card-1']);
    });

    test('a grouped stack only glows the instances in the combo', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'tacocat', 'tacocat', 'skip']
        });

        await page.locator(HINT).hover();

        // Three of a kind uses the first three instances; the fourth duplicate
        // must not glow even though it renders in the same group.
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(3);
        expect(await getHighlightedIds(page)).toEqual([
            'test-card-0',
            'test-card-1',
            'test-card-2'
        ]);
    });

    test('clicking the hint toggles a persistent glow and a second click clears it', async ({
        page
    }) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'skip', 'defuse', 'nope']
        });

        await page.locator(HINT).click();
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(2);

        // The pointer is still over the hint, so the second click must clear
        // both the persistent state and the hover preview.
        await page.locator(HINT).click();
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(0);

        await page.mouse.move(0, 0);
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(0);
    });

    test('the persistent glow clears when a highlighted card leaves the hand', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'skip', 'defuse', 'nope']
        });

        await page.locator(HINT).click();
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(2);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const human = state.players.find((player) => player.isHuman);
                const comboCard = human.hand.find((card) => card.instanceId === 'test-card-0');
                human.hand = human.hand.filter((card) => card !== comboCard);
                state.discardPile.push(comboCard);
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator(HIGHLIGHTED)).toHaveCount(0);
        await expect(page.locator(HINT)).toBeHidden();
    });

    test('the persistent glow clears on a turn change and does not come back', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'skip', 'defuse', 'nope']
        });

        await page.locator(HINT).click();
        await page.mouse.move(0, 0);
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(2);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.currentPlayerIndex = state.players.findIndex((player) => player.isAI);
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator(HINT)).toBeHidden();
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(0);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.currentPlayerIndex = state.players.findIndex((player) => player.isHuman);
                state.turnPhase = 'action';
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator(HINT)).toBeVisible();
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(0);
    });

    test('the best tier wins: five different glows instead of the pair', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: [
                'tacocat',
                'cattermelon',
                'hairy_potato_cat',
                'beard_cat',
                'rainbow_cat',
                'tacocat'
            ]
        });

        await page.locator(HINT).click();

        await expect(page.locator(HINT)).toHaveText('You can play a combo — 5 different cats');
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(5);
        expect(await getHighlightedIds(page)).toEqual([
            'test-card-0',
            'test-card-1',
            'test-card-2',
            'test-card-3',
            'test-card-4'
        ]);
    });

    test('two pairs glow the first pair by hand order', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'cattermelon', 'cattermelon', 'skip']
        });

        await page.locator(HINT).hover();

        expect(await getHighlightedIds(page)).toEqual(['test-card-0', 'test-card-1']);
    });

    test('nothing glows when there is no combo', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['skip', 'attack', 'favor', 'shuffle', 'see_the_future']
        });

        await expect(page.locator(HINT)).toBeHidden();
        await page.locator('#player-hand').hover();
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(0);
    });

    test('nothing glows when the hint is hidden on another player turn', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'skip', 'defuse', 'nope']
        });

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.currentPlayerIndex = state.players.findIndex((player) => player.isAI);
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator(HINT)).toBeHidden();
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(0);
    });
});
