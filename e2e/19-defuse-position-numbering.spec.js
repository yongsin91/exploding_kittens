// Issue #150 — defuse placement numbering: position counts cards from the top.
//
// 0 = top of the deck (drawn next), deckSize = bottom (drawn last).
// These specs drive the real browser UI: draw the Exploding Kitten, move the
// real defuse slider, click "Place Here", then observe the real next draw.

const {test, expect} = require('@playwright/test');
const {setupControlledGame, getGameState, waitForHumanTurn} = require('./helpers');

/** Dismiss the hot-seat pass screen if it is showing. */
async function dismissPassScreenIfPresent(page, timeout = 4000) {
    const overlay = page.locator('#pass-screen-overlay');
    const start = Date.now();
    while (Date.now() - start < timeout) {
        const isActive = await overlay
            .evaluate(
                (el) => el.classList.contains('pass-screen--active') && el.style.display !== 'none'
            )
            .catch(() => false);
        if (isActive) {
            await page.locator('#pass-screen-btn').click();
            await page.waitForTimeout(300);
            return;
        }
        await page.waitForTimeout(100);
    }
}

/** Move the defuse slider to `position` and fire its input event. */
async function setDefusePosition(page, position) {
    const slider = page.locator('#defuse-position-slider');
    await slider.evaluate((el, value) => {
        el.value = String(value);
        el.dispatchEvent(new Event('input', {bubbles: true}));
    }, position);
}

async function givePlayerOneNoDefuse(page, cardTypes) {
    await page.evaluate((types) => {
        const make = (type, i) => {
            const def = window.CARD_TYPES[type];
            return {
                instanceId: 'test-p1-' + i,
                type: type,
                emoji: def.emoji,
                name: def.name,
                cornerIcon: def.cornerIcon || null
            };
        };
        window.GameState.mutate(function (state) {
            state.players[1].hand = types.map((type, i) => make(type, i));
        });
        window.UIRenderer.forceRender();
    }, cardTypes);
}

test.describe('Issue #150 — defuse position numbering (0 = top)', () => {
    test('placing at 0 puts the kitten on top: the next draw is the kitten again', async ({
        page
    }) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'hotseat',
            handCards: ['defuse', 'skip'],
            deckCards: ['skip', 'attack', 'favor', 'exploding_kitten']
        });
        await dismissPassScreenIfPresent(page);

        // Player 1 must not be able to defuse, so drawing the kitten proves
        // the kitten really was the next card.
        await givePlayerOneNoDefuse(page, ['skip']);

        await page.locator('#draw-btn').click();
        await expect(page.locator('#defuse-modal')).toHaveClass(/modal--active/);

        const deckSize = await page.evaluate(() => window.GameState.getState().drawPile.length);
        expect(deckSize).toBe(3);

        // The slider's public numbering: 0 = top.
        await expect(page.locator('#defuse-position-slider')).toHaveAttribute('max', '3');
        await expect(page.locator('#defuse-deck-picker')).toContainText('Top — drawn next');
        await expect(page.locator('#defuse-deck-picker')).toContainText('Bottom — drawn last');

        await setDefusePosition(page, 0);
        await expect(page.locator('#defuse-deck-picker .defuse-readout')).toHaveText(
            'The Exploding Kitten will be drawn after 0 cards'
        );

        await page.locator('#defuse-confirm-btn').click();
        await page.waitForTimeout(500);

        // Observation: the kitten is now the top card (array end = drawn next).
        const topCard = await page.evaluate(() => {
            const pile = window.GameState.getState().drawPile;
            return pile[pile.length - 1].type;
        });
        expect(topCard).toBe('exploding_kitten');

        // Real next draw: player 1 draws it and is eliminated (no defuse).
        await dismissPassScreenIfPresent(page);
        await waitForHumanTurn(page);
        await page.locator('#draw-btn').click();
        await page.waitForTimeout(1000);

        const state = await getGameState(page);
        expect(state.players[1].isAlive).toBe(false);
    });

    test('placing at N puts the kitten at the bottom: it is the last card drawn', async ({
        page
    }) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'hotseat',
            handCards: ['defuse', 'skip'],
            deckCards: ['skip', 'attack', 'favor', 'exploding_kitten']
        });
        await dismissPassScreenIfPresent(page);

        await page.locator('#draw-btn').click();
        await expect(page.locator('#defuse-modal')).toHaveClass(/modal--active/);

        const deckSize = await page.evaluate(() => window.GameState.getState().drawPile.length);
        expect(deckSize).toBe(3);

        await setDefusePosition(page, deckSize);
        await expect(page.locator('#defuse-deck-picker .defuse-readout')).toHaveText(
            'The Exploding Kitten will be drawn after 3 cards'
        );

        await page.locator('#defuse-confirm-btn').click();
        await page.waitForTimeout(500);

        const pile = await page.evaluate(() => {
            const p = window.GameState.getState().drawPile;
            return {
                length: p.length,
                bottom: p[0].type,
                top: p[p.length - 1].type
            };
        });
        expect(pile.length).toBe(4);
        // Bottom of the deck is the array start because draws use pop().
        expect(pile.bottom).toBe('exploding_kitten');
        expect(pile.top).not.toBe('exploding_kitten');

        // The next real draw is NOT the kitten.
        await dismissPassScreenIfPresent(page);
        await waitForHumanTurn(page);
        await page.locator('#draw-btn').click();
        await page.waitForTimeout(1000);

        const after = await page.evaluate(() => {
            const p = window.GameState.getState().drawPile;
            return {
                stillInDeck: p.some((c) => c.type === 'exploding_kitten'),
                bottom: p[0] && p[0].type
            };
        });
        expect(after.stillInDeck).toBe(true);
        expect(after.bottom).toBe('exploding_kitten');
    });
});
