// Issue #143: sprite-sheet effects fire on the five real resolution paths and
// hand cards use the stepped deal-in transition. Effects are fire-and-forget,
// so each spec records additions with a MutationObserver and then waits for the
// overlay to clean itself up.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

async function recordEffects(page) {
    await page.evaluate(() => {
        window.__effectClasses = [];
        const board = document.querySelector('.game-board');
        window.__effectObserver = new MutationObserver(function (mutations) {
            mutations.forEach(function (mutation) {
                mutation.addedNodes.forEach(function (node) {
                    if (node.classList && node.classList.contains('effect')) {
                        window.__effectClasses.push(node.className);
                    }
                });
            });
        });
        window.__effectObserver.observe(board, {childList: true});
    });
}

async function expectEffect(page, name) {
    await expect
        .poll(
            () =>
                page.evaluate(
                    (effectName) =>
                        (window.__effectClasses || []).some((className) =>
                            className.includes('effect--' + effectName)
                        ),
                    name
                ),
            {timeout: 10000}
        )
        .toBe(true);
}

async function expectEffectCleanedUp(page) {
    await expect.poll(() => page.locator('.effect').count(), {timeout: 10000}).toBe(0);
}

test.describe('Sprite effect triggers (#143)', () => {
    test('explosion plays when an unfused kitten is drawn', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'nope'],
            deckCards: ['skip', 'exploding_kitten']
        });
        await recordEffects(page);

        await page.locator('#draw-btn').click();

        await expectEffect(page, 'explosion');
        await expectEffectCleanedUp(page);
    });

    test('defuse plays when the defuse modal resolves', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'defuse'],
            deckCards: ['skip', 'exploding_kitten']
        });

        await page.locator('#draw-btn').click();
        await expect(page.locator('#defuse-modal')).toHaveClass(/modal--active/);
        await recordEffects(page);

        await page.locator('#defuse-confirm-btn').click();

        await expectEffect(page, 'defuse');
        await expectEffectCleanedUp(page);
    });

    test('nope plays when a nope is played against an action', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['nope', 'attack'],
            deckCards: ['skip', 'defuse', 'skip'],
            aiHandCards: ['nope', 'defuse', 'tacocat']
        });

        await page.locator('#player-hand .card[data-card-type="attack"]').first().click();
        await expect(page.locator('#nope-yes-btn')).toBeEnabled();
        await recordEffects(page);

        await page.locator('#nope-yes-btn').click();

        await expectEffect(page, 'nope');
        await expectEffectCleanedUp(page);
    });

    test('shuffle plays when a shuffle card resolves', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['shuffle', 'skip', 'defuse'],
            deckCards: ['skip', 'attack', 'favor']
        });
        await recordEffects(page);

        await page.locator('#player-hand .card[data-card-type="shuffle"]').first().click();

        await expectEffect(page, 'shuffle');
        await expectEffectCleanedUp(page);
    });

    test('draw plays when a card is drawn from the deck', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'nope'],
            deckCards: ['skip', 'attack']
        });
        await recordEffects(page);

        await page.locator('#draw-btn').click();

        await expectEffect(page, 'draw');
        await expectEffectCleanedUp(page);
    });
});

test.describe('Stepped card transitions (#143)', () => {
    test('a dealt card gets the deal-in transition class', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'attack', 'favor']});

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const human = state.players.find(function (player) {
                    return player.isHuman;
                });
                const def = window.CARD_TYPES.defuse;
                human.hand.push({
                    instanceId: 'deal-in-card',
                    type: 'defuse',
                    emoji: def.emoji,
                    name: def.name,
                    cornerIcon: def.cornerIcon || null
                });
            });
            window.UIRenderer.forceRender();
        });

        const dealt = page.locator('#player-hand .card[data-instance-id="deal-in-card"]');
        await expect(dealt).toHaveCount(1);
        await expect(dealt).toHaveClass(/card--deal-in/);
    });
});
