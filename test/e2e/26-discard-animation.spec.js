// Issue #105: the slide-to-discard animation belongs to the card that was just
// played, not to every card that becomes the top of the discard pile. Cards
// reach the pile from eliminated hands (04-player), combos (07-combo) and nope
// resolution (08-nope) without being the most recently played card.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

const SLIDE_CLASS = /card--slide-to-discard/;

/**
 * Push a card onto the discard pile through game state.
 * @param {import('@playwright/test').Page} page
 * @param {object} opts
 * @param {string} opts.instanceId
 * @param {string} opts.type
 * @param {string|null} opts.lastPlayedCardId - value written to state.lastPlayedCardId
 */
async function pushDiscardCard(page, opts) {
    await page.evaluate((cardOpts) => {
        window.GameState.mutate(function (state) {
            const def = window.CARD_TYPES[cardOpts.type];
            state.discardPile.push({
                instanceId: cardOpts.instanceId,
                type: cardOpts.type,
                emoji: def.emoji,
                name: def.name,
                cornerIcon: def.cornerIcon || null
            });
            state.lastPlayedCardId = cardOpts.lastPlayedCardId;
        });
        window.UIRenderer.forceRender();
    }, opts);
    await page.waitForTimeout(100);
}

test.describe('Discard pile slide animation (#105)', () => {
    test('the most recently played card gets the slide-to-discard animation', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'attack', 'favor']});

        await pushDiscardCard(page, {
            instanceId: 'played-card',
            type: 'shuffle',
            lastPlayedCardId: 'played-card'
        });

        const topCard = page.locator('#discard-pile .card[data-instance-id="played-card"]');
        await expect(topCard).toHaveCount(1);
        await expect(topCard).toHaveClass(SLIDE_CLASS);
    });

    test('a top card that was not played gets no slide-to-discard animation', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'attack', 'favor']});

        // An eliminated player's hand lands on the pile — nothing was played.
        await pushDiscardCard(page, {
            instanceId: 'unplayed-card',
            type: 'tacocat',
            lastPlayedCardId: null
        });

        const topCard = page.locator('#discard-pile .card[data-instance-id="unplayed-card"]');
        await expect(topCard).toHaveCount(1);
        await expect(topCard).not.toHaveClass(SLIDE_CLASS);
    });

    test('the animation does not replay when an unplayed card becomes the top', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'attack', 'favor']});

        await pushDiscardCard(page, {
            instanceId: 'played-card',
            type: 'shuffle',
            lastPlayedCardId: 'played-card'
        });
        await expect(
            page.locator('#discard-pile .card[data-instance-id="played-card"]')
        ).toHaveClass(SLIDE_CLASS);

        // lastPlayedCardId still points at the card played before it.
        await pushDiscardCard(page, {
            instanceId: 'later-unplayed-card',
            type: 'tacocat',
            lastPlayedCardId: 'played-card'
        });

        const topCard = page.locator('#discard-pile .card[data-instance-id="later-unplayed-card"]');
        await expect(topCard).toHaveCount(1);
        await expect(topCard).not.toHaveClass(SLIDE_CLASS);
    });
});
