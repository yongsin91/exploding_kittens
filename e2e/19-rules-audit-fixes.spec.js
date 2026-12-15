// Rules Audit Issues #78–#83: E2E tests
// #78 (Critical): Starting hand size — 7 cards + 1 Defuse = 8 total
// #79 (Critical): Defuse distribution for 2-3p games
// #80 (High): Attack stacking math — (remaining-1)+2 should be remaining+2
// #81 (High): Counter-attack broken — deactivateAttack clears pendingAttackForNext
// #82 (Medium): Player's hand not discarded on EK death
// #83 (Low): Attack card description text

const {test, expect} = require('@playwright/test');
const {
    gotoGame,
    startGame,
    waitForHumanTurn,
    setupControlledGame,
    dismissNopeIfPresent
} = require('./helpers');

test.describe('Rules Audit Issues #78–#83', () => {
    // ========== Issue #78: Starting hand size ==========

    test.describe('#78 — Starting hand size (7 + 1 Defuse = 8)', () => {
        test('each player receives 8 cards after game init (2p)', async ({page}) => {
            await gotoGame(page);
            await startGame(page, {playerCount: 2, gameMode: 'ai'});
            await waitForHumanTurn(page);

            const state = await page.evaluate(() => {
                const s = window.GameState.getState();
                return s.players.map((p) => ({
                    name: p.name,
                    handLength: p.hand.length,
                    defuseCount: p.hand.filter((c) => c.type === 'defuse').length
                }));
            });

            // Each player should have 8 cards total (7 regular + 1 Defuse)
            for (const player of state) {
                expect(player.handLength).toBe(8);
                expect(player.defuseCount).toBe(1);
            }
        });

        test('each player receives 8 cards after game init (4p hotseat)', async ({page}) => {
            await gotoGame(page);
            await startGame(page, {playerCount: 4, gameMode: 'hotseat'});

            const state = await page.evaluate(() => {
                const s = window.GameState.getState();
                return s.players.map((p) => ({
                    name: p.name,
                    handLength: p.hand.length,
                    defuseCount: p.hand.filter((c) => c.type === 'defuse').length
                }));
            });

            for (const player of state) {
                expect(player.handLength).toBe(8);
                expect(player.defuseCount).toBe(1);
            }
        });
    });

    // ========== Issue #79: Defuse distribution for 2-3p ==========

    test.describe('#79 — Defuse distribution in deck', () => {
        test('2p game has 2 extra Defuses in deck', async ({page}) => {
            await gotoGame(page);
            await startGame(page, {playerCount: 2, gameMode: 'ai'});
            await waitForHumanTurn(page);

            const defusesInDeck = await page.evaluate(
                () => window.GameState.getState().drawPile.filter((c) => c.type === 'defuse').length
            );
            // 6 total - 2 dealt = 4 remaining, but only 2 go back
            expect(defusesInDeck).toBe(2);
        });

        test('3p game has 2 extra Defuses in deck', async ({page}) => {
            await gotoGame(page);
            await startGame(page, {playerCount: 3, gameMode: 'ai'});
            await waitForHumanTurn(page);

            const defusesInDeck = await page.evaluate(
                () => window.GameState.getState().drawPile.filter((c) => c.type === 'defuse').length
            );
            // 6 total - 3 dealt = 3 remaining, but only 2 go back
            expect(defusesInDeck).toBe(2);
        });

        test('4p game has 2 extra Defuses in deck', async ({page}) => {
            await gotoGame(page);
            await startGame(page, {playerCount: 4, gameMode: 'ai'});
            await waitForHumanTurn(page);

            const defusesInDeck = await page.evaluate(
                () => window.GameState.getState().drawPile.filter((c) => c.type === 'defuse').length
            );
            // 6 total - 4 dealt = 2 remaining, all go back
            expect(defusesInDeck).toBe(2);
        });

        test('5p game has 1 extra Defuse in deck', async ({page}) => {
            await gotoGame(page);
            await startGame(page, {playerCount: 5, gameMode: 'ai'});
            await waitForHumanTurn(page);

            const defusesInDeck = await page.evaluate(
                () => window.GameState.getState().drawPile.filter((c) => c.type === 'defuse').length
            );
            // 6 total - 5 dealt = 1 remaining, all go back
            expect(defusesInDeck).toBe(1);
        });
    });

    // ========== Issue #80 + #81: Attack stacking math and counter-attack ==========

    test.describe('#80+#81 — Counter-attack passes remaining+2 turns', () => {
        test('player under attack (2 turns) plays Attack → next player gets 4 turns', async ({
            page
        }) => {
            // Set up a controlled game where the human is under attack with 2 turns
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['attack', 'skip', 'favor', 'shuffle', 'see_the_future'],
                // Deck: first card (top) is a safe card for the human's second draw
                deckCards: ['skip', 'shuffle', 'see_the_future', 'favor', 'skip']
            });

            // Give the AI only safe cards (no nope) so it can't cancel the attack
            await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    const make = (type, i) => ({
                        instanceId: 'ai-card-' + i,
                        type: type,
                        emoji: window.CARD_TYPES[type].emoji,
                        name: window.CARD_TYPES[type].name,
                        cornerIcon: window.CARD_TYPES[type].cornerIcon || null
                    });
                    state.players[1].hand = [make('skip', 0), make('shuffle', 1)];
                });
                window.UIRenderer.forceRender();
            });
            await page.waitForTimeout(300);

            // Put the human under attack with 2 turns remaining
            await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    state.attackTurnsRemaining = 2;
                });
                window.UIRenderer.forceRender();
            });
            await page.waitForTimeout(300);

            // Play Attack card via real UI click
            await page.locator('#player-hand .card[data-card-type="attack"]').click();
            await page.waitForTimeout(500);

            // Dismiss the nope window (let the attack happen)
            await dismissNopeIfPresent(page, 6000);
            await page.waitForTimeout(1000);

            // After nope resolves, the same player goes again (attackTurnsRemaining was 2,
            // decremented to 1). The pendingAttackForNext should be 4 (2+2).
            const stateAfterNope = await page.evaluate(() => {
                const s = window.GameState.getState();
                return {
                    pendingAttackForNext: s.pendingAttackForNext || 0,
                    attackTurnsRemaining: s.attackTurnsRemaining,
                    currentPlayerIndex: s.currentPlayerIndex
                };
            });

            // Verify the math: 2 remaining + 2 = 4 (not 3)
            expect(stateAfterNope.pendingAttackForNext).toBe(4);

            // The same player should be going again (still owes 1 turn)
            expect(stateAfterNope.attackTurnsRemaining).toBe(1);

            // End the remaining turn by drawing a card
            await page.locator('#draw-btn').click();

            // Poll for the AI to become the current player and capture the
            // attackTurnsRemaining at that exact moment (before the AI acts)
            let aiTurnState = null;
            for (let i = 0; i < 50; i++) {
                const s = await page.evaluate(() => {
                    const state = window.GameState.getState();
                    const player = state.players[state.currentPlayerIndex];
                    return {
                        currentPlayerIndex: state.currentPlayerIndex,
                        attackTurnsRemaining: state.attackTurnsRemaining,
                        isAI: player ? player.isAI : false,
                        playerId: player ? player.id : -1
                    };
                });
                if (s.isAI) {
                    aiTurnState = s;
                    break;
                }
                await page.waitForTimeout(100);
            }

            expect(aiTurnState).not.toBeNull();
            // The AI should be under attack (at least 3 turns — the AI may
            // have already taken one action, decrementing from 4 to 3)
            expect(aiTurnState.attackTurnsRemaining).toBeGreaterThanOrEqual(3);
        });
    });

    // ========== Issue #82: Hand not discarded on EK death ==========

    test.describe('#82 — Hand discarded on EK death', () => {
        test('player draws EK without Defuse → hand cards go to discard pile', async ({page}) => {
            // Set up controlled game with known hand (NO Defuse) and EK on top of deck
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['skip', 'favor', 'shuffle'],
                // Top of deck (last element) is Exploding Kitten
                deckCards: ['skip', 'shuffle', 'see_the_future', 'favor', 'exploding_kitten']
            });

            const handBefore = await page.evaluate(() =>
                window.GameState.getState().players[0].hand.map((c) => c.type)
            );
            expect(handBefore.length).toBe(3);

            const discardBefore = await page.evaluate(
                () => window.GameState.getState().discardPile.length
            );

            // Draw a card — should draw the Exploding Kitten
            await page.locator('#draw-btn').click();
            await page.waitForTimeout(2000);

            const stateAfter = await page.evaluate(() => {
                const s = window.GameState.getState();
                return {
                    playerAlive: s.players[0].isAlive,
                    handLength: s.players[0].hand.length,
                    handTypes: s.players[0].hand.map((c) => c.type),
                    discardPileTypes: s.discardPile.map((c) => c.type),
                    discardPileLength: s.discardPile.length
                };
            });

            // Player should be dead
            expect(stateAfter.playerAlive).toBe(false);
            // Hand should be empty
            expect(stateAfter.handLength).toBe(0);
            // All hand cards should be in the discard pile
            for (const cardType of handBefore) {
                expect(stateAfter.discardPileTypes).toContain(cardType);
            }
            // Discard pile should have grown by at least the hand cards + EK
            expect(stateAfter.discardPileLength).toBeGreaterThanOrEqual(
                discardBefore + handBefore.length + 1
            );
        });
    });

    // ========== Issue #83: Attack card description text ==========

    test.describe('#83 — Attack card description text', () => {
        test('attack card description says "takes 2 turns in a row"', async ({page}) => {
            await gotoGame(page);
            await startGame(page, {playerCount: 2, gameMode: 'ai'});
            await waitForHumanTurn(page);

            const description = await page.evaluate(() => window.CARD_TYPES.attack.description);
            expect(description).toBe(
                'End turn without drawing. Next player takes 2 turns in a row'
            );
        });
    });
});
