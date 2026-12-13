// Contained bug fixes: defuse modal safety, favor AI/human selection
// Bug 4: Defuse popup cannot be dismissed (backdrop/Escape)
// Bug 5: Favor against AI does not reveal AI hand
// Bug 6: AI Favor against human prompts the human to choose a card

const {test, expect} = require('@playwright/test');
const {
    gotoGame,
    startGame,
    waitForHumanTurn,
    setupControlledGame,
    dismissNopeIfPresent
} = require('./helpers');

test.describe('Contained bug fixes', () => {
    test.describe('Bug 4 - Defuse modal is mandatory', () => {
        test('cannot be dismissed by backdrop click or Escape', async ({page}) => {
            // Human has a Defuse; EK is on top of the deck (last array element).
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['defuse', 'skip', 'favor'],
                deckCards: ['shuffle', 'see_the_future', 'skip', 'exploding_kitten']
            });

            // Draw the Exploding Kitten via the real draw button.
            await page.locator('#draw-btn').click();
            await expect(page.locator('#defuse-modal')).toHaveClass(/modal--active/);

            // Snapshot: defuse card still in hand, EK not discarded.
            const before = await page.evaluate(() => {
                const s = window.GameState.getState();
                const human = s.players[0];
                return {
                    hasDefuse: human.hand.some((c) => c.type === 'defuse'),
                    discardLen: s.discardPile.length,
                    modal: s.activeModal
                };
            });
            expect(before.hasDefuse).toBe(true);
            expect(before.modal).toBe('defuse-modal');

            // Attempt 1: click the backdrop (a viewport corner that is on the
            // overlay but outside the centered modal content).
            await page.mouse.click(5, 5);
            await page.waitForTimeout(300);
            await expect(page.locator('#defuse-modal')).toHaveClass(/modal--active/);

            // Attempt 2: press Escape.
            await page.keyboard.press('Escape');
            await page.waitForTimeout(300);
            await expect(page.locator('#defuse-modal')).toHaveClass(/modal--active/);

            // Nothing should have been consumed/discarded by the failed dismissals.
            const after = await page.evaluate(() => {
                const s = window.GameState.getState();
                const human = s.players[0];
                return {
                    hasDefuse: human.hand.some((c) => c.type === 'defuse'),
                    discardLen: s.discardPile.length,
                    modal: s.activeModal
                };
            });
            expect(after.hasDefuse).toBe(true);
            expect(after.discardLen).toBe(before.discardLen);
            expect(after.modal).toBe('defuse-modal');

            // Completing the action (Place Here) DOES close the modal.
            await page.locator('#defuse-confirm-btn').click();
            await page.waitForTimeout(300);
            await expect(page.locator('#defuse-modal')).not.toHaveClass(/modal--active/);
        });
    });

    test.describe('Bug 5 - Favor against AI hides AI hand', () => {
        test('AI chooses a card; its hand is never shown to the human', async ({page}) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                aiDifficulty: 'easy',
                handCards: ['favor', 'skip'],
                deckCards: ['shuffle', 'see_the_future', 'skip', 'attack', 'tacocat']
            });

            // Give the AI a known hand with no Nope card (so it cannot cancel
            // the favor) and at least one card to give.
            const aiHandBefore = await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    const make = (type, i) => ({
                        instanceId: 'ai-card-' + i,
                        type: type,
                        emoji: window.CARD_TYPES[type].emoji,
                        name: window.CARD_TYPES[type].name,
                        cornerIcon: window.CARD_TYPES[type].cornerIcon || null
                    });
                    state.players[1].hand = [make('tacocat', 0), make('shuffle', 1)];
                });
                window.UIRenderer.forceRender();
                return window.GameState.getState().players[1].hand.length;
            });
            expect(aiHandBefore).toBe(2);

            // Play the Favor card via the real hand click.
            await page.locator('#player-hand .card[data-card-type="favor"]').click();
            await expect(page.locator('#favor-target-modal')).toHaveClass(/modal--active/);

            // Target the AI.
            await page.locator('#favor-target-list .target-btn').first().click();

            // Nope window auto-resolves in AI mode (~1s). Wait for resolution.
            await page.waitForTimeout(3000);

            // The favor-give modal must NOT open - the AI hand is never revealed.
            const giveModalActive = await page
                .locator('#favor-give-modal')
                .evaluate((el) => el.classList.contains('modal--active'));
            expect(giveModalActive).toBe(false);

            // The human received a card from the AI (AI hand shrank by 1).
            const result = await page.evaluate(() => {
                const s = window.GameState.getState();
                return {
                    aiHandLen: s.players[1].hand.length,
                    humanHandLen: s.players[0].hand.length,
                    log: s.actionLog.map((e) => e.description)
                };
            });
            expect(result.aiHandLen).toBe(1);
            // Human: played favor (-1) then received a card (+1) => net unchanged.
            expect(result.humanHandLen).toBe(2);
            // Action log records the transfer.
            expect(result.log.some((d) => d.indexOf('gave a card') !== -1)).toBe(true);
        });
    });

    test.describe('Bug 6 - AI Favor against human prompts human', () => {
        test('human is prompted to choose a card to give', async ({page}) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                aiDifficulty: 'medium',
                handCards: ['tacocat', 'attack', 'shuffle'],
                deckCards: [
                    'shuffle',
                    'see_the_future',
                    'skip',
                    'attack',
                    'tacocat',
                    'skip',
                    'shuffle',
                    'see_the_future',
                    'skip',
                    'attack'
                ]
            });

            // Give the AI a hand that will make it play Favor (priority 4):
            // no skip/attack/see_the_future to trigger higher priorities.
            await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    const make = (type, i) => ({
                        instanceId: 'ai-card-' + i,
                        type: type,
                        emoji: window.CARD_TYPES[type].emoji,
                        name: window.CARD_TYPES[type].name,
                        cornerIcon: window.CARD_TYPES[type].cornerIcon || null
                    });
                    state.players[1].hand = [make('favor', 0), make('tacocat', 1)];
                });
            });

            const humanHandBefore = await page.evaluate(
                () => window.GameState.getState().players[0].hand.length
            );
            const aiHandBefore = await page.evaluate(
                () => window.GameState.getState().players[1].hand.length
            );

            // Hand control to the AI so it plays Favor via the real AI turn flow.
            await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    state.currentPlayerIndex = 1;
                    state.turnPhase = 'action';
                    state.cardsPlayed = [];
                    state.activeModal = null;
                    state.nopeWindowActive = false;
                });
                window.AIController.handleAITurn(1);
            });

            // Wait for the AI to act (1500ms delay) then dismiss the nope prompt
            // so the favor proceeds.
            await page.waitForTimeout(2000);
            await dismissNopeIfPresent(page, 8000);
            await page.waitForTimeout(500);

            // The favor-give modal should now prompt the human to pick a card.
            await expect(page.locator('#favor-give-modal')).toHaveClass(/modal--active/, {
                timeout: 5000
            });

            // The modal shows the human own cards (clickable), not the AI.
            const giveCardsCount = await page.locator('#favor-give-cards .card').count();
            expect(giveCardsCount).toBe(humanHandBefore);

            // Human picks a card to give via the real UI.
            await page.locator('#favor-give-cards .card').first().click();
            await page.waitForTimeout(500);

            // Modal closes; the card moved from human to AI.
            await expect(page.locator('#favor-give-modal')).not.toHaveClass(/modal--active/);
            const result = await page.evaluate(() => {
                const s = window.GameState.getState();
                return {
                    humanHandLen: s.players[0].hand.length,
                    aiHandLen: s.players[1].hand.length
                };
            });
            expect(result.humanHandLen).toBe(humanHandBefore - 1);
            // AI: played favor (-1) then received a card (+1) => net unchanged.
            expect(result.aiHandLen).toBe(aiHandBefore);
        });
    });
});
