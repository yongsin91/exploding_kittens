// Issue #228 — identical cards must sit together in the hand and combo view.
// The display order is grouped by card type (CARD_TYPES order) with an
// instanceId tie-break; game-state array order is never touched.

const {test, expect} = require('@playwright/test');
const {
    gotoGame,
    startGame,
    waitForHumanTurn,
    getGameState,
    getHandCardTypes,
    setupControlledGame
} = require('./helpers');

/**
 * Assert every run of a card type is contiguous (no type appears twice in
 * separated runs).
 * @param {string[]} types
 */
function expectGrouped(types) {
    const seen = new Set();
    let previous = null;
    for (const type of types) {
        if (type !== previous) {
            expect(seen.has(type), `${type} appears in more than one group: ${types}`).toBe(false);
            seen.add(type);
            previous = type;
        }
    }
}

async function getComboCardTypes(page) {
    return await page
        .locator('#combo-card-selector .card')
        .evaluateAll((els) => els.map((el) => el.dataset.cardType));
}

/**
 * Dismiss the hot-seat pass screen if it is covering the table.
 * @param {import('@playwright/test').Page} page
 */
async function dismissPassScreen(page) {
    const overlay = page.locator('#pass-screen-overlay');
    const isActive = await overlay
        .evaluate(
            (el) => el.classList.contains('pass-screen--active') && el.style.display !== 'none'
        )
        .catch(() => false);
    if (isActive) {
        await page.locator('#pass-screen-btn').click();
        await page.waitForTimeout(200);
    }
}

test.describe('Group identical cards (#228)', () => {
    test('main hand renders grouped after drawing a card', async ({page}) => {
        // Hot-seat keeps the human hand readable: after a draw the turn passes
        // to the other human (the AI path renders "thinking" instead of cards).
        await setupControlledGame(page, {
            handCards: ['tacocat', 'defuse', 'tacocat', 'skip', 'tacocat', 'nope'],
            // Last entry is the top of the draw pile.
            deckCards: ['defuse', 'skip', 'nope', 'attack', 'favor'],
            gameMode: 'hotseat'
        });
        await dismissPassScreen(page);
        await expect(page.locator('#player-hand .card')).toHaveCount(6);

        // Player 0 draws Favor, then player 1 draws Attack to hand the turn back.
        await page.locator('#draw-btn').click();
        await expect(page.locator('#pass-screen-overlay')).toHaveClass(/pass-screen--active/);
        await dismissPassScreen(page);
        await waitForHumanTurn(page);
        await page.locator('#draw-btn').click();
        await expect(page.locator('#pass-screen-overlay')).toHaveClass(/pass-screen--active/);
        await dismissPassScreen(page);
        await waitForHumanTurn(page);
        await expect(page.locator('#player-hand .card')).toHaveCount(7, {timeout: 5000});

        const types = await getHandCardTypes(page);
        expectGrouped(types);
        // Drawn Favor lands with its kind, not at the end of the hand.
        expect(types.filter((t) => t === 'favor')).toHaveLength(1);
        expect(types.filter((t) => t === 'tacocat')).toHaveLength(3);

        // The underlying game state keeps acquisition order.
        const state = await getGameState(page);
        // Player 0 is the first human in hot-seat mode.
        expect(state.players[0].handTypes).toEqual([
            'tacocat',
            'defuse',
            'tacocat',
            'skip',
            'tacocat',
            'nope',
            'favor'
        ]);
    });

    test('combo view lists cards grouped by type', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['tacocat', 'defuse', 'cattermelon', 'tacocat', 'skip', 'cattermelon'],
            deckCards: ['defuse', 'skip', 'nope', 'attack', 'favor']
        });

        // A duplicated cat card opens the combo modal.
        await page.locator('#player-hand .card[data-card-type="tacocat"]').first().click();
        await expect(page.locator('#combo-modal')).toHaveClass(/modal--active/);

        const types = await getComboCardTypes(page);
        expect(types).toEqual(['tacocat', 'tacocat', 'cattermelon', 'cattermelon']);
        expectGrouped(types);
    });

    test('combo selection toggles by instanceId after grouping', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['cattermelon', 'defuse', 'tacocat', 'cattermelon', 'tacocat'],
            deckCards: ['defuse', 'skip', 'nope', 'attack', 'favor']
        });

        await page.locator('#player-hand .card[data-card-type="tacocat"]').first().click();
        await expect(page.locator('#combo-modal')).toHaveClass(/modal--active/);

        const comboCards = page.locator('#combo-card-selector .card');
        const ids = await comboCards.evaluateAll((els) => els.map((el) => el.dataset.instanceId));

        await comboCards.nth(0).click();
        await comboCards.nth(1).click();

        await expect(comboCards.nth(0)).toHaveClass(/card--selected/);
        await expect(comboCards.nth(1)).toHaveClass(/card--selected/);
        expect(await page.evaluate(() => window.UIRenderer.getSelectedComboCards())).toEqual([
            ids[0],
            ids[1]
        ]);

        // Toggling the first card off leaves the second selected.
        await comboCards.nth(0).click();
        await expect(comboCards.nth(0)).not.toHaveClass(/card--selected/);
        await expect(comboCards.nth(1)).toHaveClass(/card--selected/);
        expect(await page.evaluate(() => window.UIRenderer.getSelectedComboCards())).toEqual([
            ids[1]
        ]);
    });

    test('unchanged hand is not rebuilt on unrelated re-renders', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['tacocat', 'defuse', 'tacocat', 'skip'],
            deckCards: ['defuse', 'skip', 'nope', 'attack', 'favor']
        });

        await expect(page.locator('#player-hand .card')).toHaveCount(4);

        // Tag the live DOM node: it must survive a re-render with the same hand,
        // otherwise sorting has broken the handKey diffing path.
        await page.evaluate(() => {
            document.querySelector('#player-hand .card').dataset.renderProbe = 'kept';
            window.UIRenderer.forceRender();
        });

        await expect(page.locator('#player-hand .card').first()).toHaveAttribute(
            'data-render-probe',
            'kept'
        );
        expect(await page.locator('#player-hand .card').count()).toBe(4);
    });

    test('hot-seat hand-off re-renders each hand grouped without duplicates', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'hotseat'});

        // Seed both human hands with mixed orders and render player 0.
        const hands = await page.evaluate(() => {
            const make = (type, id) => {
                const def = window.CARD_TYPES[type];
                return {
                    instanceId: id,
                    type: type,
                    emoji: def.emoji,
                    name: def.name,
                    cornerIcon: def.cornerIcon || null
                };
            };
            window.GameState.mutate(function (state) {
                state.players[0].hand = [
                    make('tacocat', 'h0-tc-1'),
                    make('defuse', 'h0-df-1'),
                    make('tacocat', 'h0-tc-2'),
                    make('skip', 'h0-sk-1')
                ];
                state.players[1].hand = [
                    make('nope', 'h1-no-1'),
                    make('cattermelon', 'h1-cm-1'),
                    make('nope', 'h1-no-2'),
                    make('cattermelon', 'h1-cm-2')
                ];
                state.currentPlayerIndex = 0;
                state.turnPhase = 'action';
                state.activeModal = null;
                state.nopeWindowActive = false;
            });
            window.UIRenderer.forceRender();
            return true;
        });
        expect(hands).toBe(true);

        let types = await getHandCardTypes(page);
        expect(types).toEqual(['defuse', 'skip', 'tacocat', 'tacocat']);

        // Hand off to player 1: the hand is rebuilt for the new player, grouped.
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.currentPlayerIndex = 1;
            });
            window.UIRenderer.forceRender();
        });

        types = await getHandCardTypes(page);
        expect(types).toEqual(['nope', 'nope', 'cattermelon', 'cattermelon']);
        expectGrouped(types);
        await expect(page.locator('#player-hand .card')).toHaveCount(4);
    });
});

test.describe('Grouping does not disturb the opening deal (#228)', () => {
    test('a freshly started game shows the dealt hand grouped', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        const types = await getHandCardTypes(page);
        expectGrouped(types);
    });
});
