// Issue #173 — Favor auto-target in 2-player games
// A 2-player game has exactly one eligible opponent, so Favor and the two
// steal combos must target them directly instead of opening a one-option
// "Choose Player to Favor" modal. 3+ player games keep the modal.

const {test, expect} = require('@playwright/test');
const {setupControlledGame, getGameState, dismissNopeIfPresent} = require('./helpers');

/**
 * Track whether the favor target modal ever became visible. A MutationObserver
 * catches transient openings that a polling assertion could miss.
 */
async function watchFavorTargetModal(page) {
    await page.evaluate(() => {
        window.__favorTargetModalShown = false;
        const modal = document.getElementById('favor-target-modal');
        if (!modal) return;
        const check = () => {
            if (modal.classList.contains('modal--active')) {
                window.__favorTargetModalShown = true;
            }
        };
        check();
        new MutationObserver(check).observe(modal, {
            attributes: true,
            attributeFilter: ['class']
        });
    });
}

async function favorTargetModalShown(page) {
    return page.evaluate(() => window.__favorTargetModalShown === true);
}

test.describe('Issue #173 — 2-player favor auto-target', () => {
    test('playing favor skips the target modal and the AI gives a card directly', async ({
        page
    }) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['favor', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor'],
            aiHandCards: ['tacocat', 'skip']
        });

        await watchFavorTargetModal(page);

        const before = await getGameState(page);
        expect(before.players[1].handLength).toBe(2);

        await page.locator('#player-hand .card[data-card-type="favor"]').click();

        // The AI nope window resolves automatically and the AI gives a card.
        await page.waitForFunction(
            () => window.GameState.getState().players[1].hand.length === 1,
            null,
            {timeout: 8000}
        );

        expect(await favorTargetModalShown(page)).toBe(false);

        const after = await getGameState(page);
        // Human: played favor (-1) then received a card (+1) => net unchanged.
        expect(after.players[0].handLength).toBe(before.players[0].handLength);
        expect(after.players[1].handLength).toBe(1);
        expect(after.activeModal).toBe(null);
    });

    test('3-player games still show the target modal for favor', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 3,
            gameMode: 'ai',
            handCards: ['favor', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor'],
            aiHandCards: ['tacocat', 'skip']
        });

        await page.locator('#player-hand .card[data-card-type="favor"]').click();

        await expect(page.locator('#favor-target-modal')).toHaveClass(/modal--active/);
        await expect(page.locator('#favor-target-list .target-btn')).toHaveCount(2);
    });
});

test.describe('Issue #173 — 2-player steal combos auto-target', () => {
    test('two of a kind skips the target modal and steals directly', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'defuse', 'nope', 'skip'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle'],
            aiHandCards: ['skip', 'defuse', 'shuffle']
        });

        await watchFavorTargetModal(page);

        const before = await getGameState(page);
        expect(before.players[1].handLength).toBe(3);

        await page.locator('#player-hand .card[data-card-type="tacocat"]').first().click();
        const comboCards = page.locator('#combo-card-selector .card');
        await comboCards.nth(0).click();
        await comboCards.nth(1).click();
        await page.locator('#combo-confirm-btn').click();

        // Nope window opens before the combo resolves; let it pass.
        await dismissNopeIfPresent(page);
        await page.waitForFunction(
            () => window.GameState.getState().players[1].hand.length === 2,
            null,
            {timeout: 8000}
        );

        expect(await favorTargetModalShown(page)).toBe(false);

        const after = await getGameState(page);
        expect(after.players[1].handLength).toBe(2);
        // Combo cards removed (-2) and one card stolen (+1) => net -1.
        expect(after.players[0].handLength).toBe(before.players[0].handLength - 1);
    });
});
