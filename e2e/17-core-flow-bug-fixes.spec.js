// Issue #71: Core flow — end-turn draw, nope window unification, AI STF memory
// Bug 1: End Turn must ALWAYS draw (only Skip/Attack exempt)
// Bug 2: Hot-seat Nope broken (HotSeat.onNopeWindow never called)
// Bug 3: Noping Attack does nothing (extra turns queued before nope window)
// Bug 4: AI combos steal before Nope window; noping does not return card
// Bug 5: AI See-the-Future memory not cleared after draws/shuffles

const {test, expect} = require('@playwright/test');
const {
    gotoGame,
    startGame,
    waitForHumanTurn,
    setupControlledGame,
    dismissNopeIfPresent
} = require('./helpers');

// Helper: dismiss the hot-seat pass screen if present
async function dismissPassScreenIfPresent(page, timeout = 2000) {
    const overlay = page.locator('#pass-screen-overlay');
    const start = Date.now();
    while (Date.now() - start < timeout) {
        const isActive = await overlay
            .evaluate(
                (el) => el.classList.contains('pass-screen--active') && el.style.display !== 'none'
            )
            .catch(() => false);
        if (isActive) {
            const btn = page.locator('#pass-screen-btn');
            if (await btn.isVisible()) {
                await btn.click();
                await page.waitForTimeout(300);
            }
            break;
        }
        await page.waitForTimeout(200);
    }
}

test.describe('Issue #71 — Core flow bug fixes', () => {
    // ========== Bug 1: End Turn must ALWAYS draw ==========

    test.describe('Bug 1 — End Turn always draws (non-skip/attack)', () => {
        test('End Turn draws a card after playing a cat card', async ({page}) => {
            // Single cat card: no combo, no nope window. After playing it,
            // End Turn should draw a card before advancing the turn.
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['tacocat'],
                deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor']
            });

            const drawPileBefore = await page.evaluate(
                () => window.GameState.getState().drawPile.length
            );
            expect(drawPileBefore).toBe(5);

            // Play the tacocat (single cat card — no nope window)
            await page.locator('#player-hand .card[data-card-type="tacocat"]').click();
            await page.waitForTimeout(300);

            // Playing a card should NOT draw
            const drawPileAfterPlay = await page.evaluate(
                () => window.GameState.getState().drawPile.length
            );
            expect(drawPileAfterPlay).toBe(5);

            // Click End Turn — should draw a card
            await page.locator('#end-turn-btn').click();
            await page.waitForTimeout(500);

            // A card should have been drawn (drawPile decreased by 1)
            const drawPileAfterEndTurn = await page.evaluate(
                () => window.GameState.getState().drawPile.length
            );
            expect(drawPileAfterEndTurn).toBe(4);
        });

        test('End Turn draws a card after playing Shuffle (nope dismissed)', async ({page}) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['shuffle', 'skip'],
                deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor', 'skip']
            });

            // Play shuffle (nopeable)
            await page.locator('#player-hand .card[data-card-type="shuffle"]').click();
            await page.waitForTimeout(500);

            // Dismiss nope if present (Let It Happen)
            await dismissNopeIfPresent(page, 8000);
            await page.waitForTimeout(500);

            const drawPileBeforeEndTurn = await page.evaluate(
                () => window.GameState.getState().drawPile.length
            );

            // Click End Turn — should draw a card
            await page.locator('#end-turn-btn').click();
            await page.waitForTimeout(500);

            const drawPileAfterEndTurn = await page.evaluate(
                () => window.GameState.getState().drawPile.length
            );
            expect(drawPileAfterEndTurn).toBe(drawPileBeforeEndTurn - 1);
        });
    });

    // ========== Bug 2: Hot-seat Nope broken ==========

    test.describe('Bug 2 — Hot-seat nope window works', () => {
        test('playing nopeable card in hot-seat triggers pass screen for other player', async ({
            page
        }) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'hotseat',
                handCards: ['shuffle', 'skip'],
                deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor']
            });

            // Dismiss the initial turn-start pass screen
            await dismissPassScreenIfPresent(page, 3000);

            // Give player 1 a nope card so they are eligible to nope
            await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    const make = (type, i) => ({
                        instanceId: 'p1-card-' + i,
                        type: type,
                        emoji: window.CARD_TYPES[type].emoji,
                        name: window.CARD_TYPES[type].name,
                        cornerIcon: window.CARD_TYPES[type].cornerIcon || null
                    });
                    state.players[1].hand = [make('nope', 0), make('skip', 1)];
                });
                window.UIRenderer.forceRender();
            });

            // Play shuffle (nopeable card)
            await page.locator('#player-hand .card[data-card-type="shuffle"]').click();
            await page.waitForTimeout(500);

            // Nope modal should be open
            await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/);

            // Pass screen should appear for player 1 (hot-seat nope flow)
            // Before fix: pass screen never appears — HotSeat.onNopeWindow is never called
            await expect(page.locator('#pass-screen-overlay')).toHaveClass(/pass-screen--active/, {
                timeout: 3000
            });
        });

        test('full hot-seat nope flow: pass screen → dismiss → let it happen → resolves', async ({
            page
        }) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'hotseat',
                handCards: ['shuffle', 'skip'],
                deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor']
            });

            // Dismiss the initial turn-start pass screen
            await dismissPassScreenIfPresent(page, 3000);

            // Give player 1 a nope card
            await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    const make = (type, i) => ({
                        instanceId: 'p1-card-' + i,
                        type: type,
                        emoji: window.CARD_TYPES[type].emoji,
                        name: window.CARD_TYPES[type].name,
                        cornerIcon: window.CARD_TYPES[type].cornerIcon || null
                    });
                    state.players[1].hand = [make('nope', 0), make('skip', 1)];
                });
                window.UIRenderer.forceRender();
            });

            // Play shuffle
            await page.locator('#player-hand .card[data-card-type="shuffle"]').click();
            await page.waitForTimeout(500);

            // Wait for pass screen for player 1
            await expect(page.locator('#pass-screen-overlay')).toHaveClass(/pass-screen--active/, {
                timeout: 3000
            });

            // Dismiss pass screen
            await page.locator('#pass-screen-btn').click();
            await page.waitForTimeout(300);

            // Nope modal should be visible now
            await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/);

            // Click "Let It Happen" — player 1 declines to nope
            await page.locator('#nope-no-btn').click();
            await page.waitForTimeout(500);

            // Nope window should be resolved (modal closed)
            await expect(page.locator('#nope-modal')).not.toHaveClass(/modal--active/);

            // Shuffle effect should have proceeded (deck was shuffled, still same size)
            const deckSize = await page.evaluate(() => window.GameState.getState().drawPile.length);
            expect(deckSize).toBe(5);
        });
    });

    // ========== Bug 3: Noping Attack does nothing ==========

    test.describe('Bug 3 — Noping Attack cancels extra turns', () => {
        test('AI nopes Attack → no pending attack for next player', async ({page}) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                aiDifficulty: 'hard',
                handCards: ['attack'],
                deckCards: ['skip', 'shuffle', 'see_the_future', 'favor', 'skip']
            });

            // Give AI a nope card — hard AI always nopes Attack when it is next
            await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    const make = (type, i) => ({
                        instanceId: 'ai-card-' + i,
                        type: type,
                        emoji: window.CARD_TYPES[type].emoji,
                        name: window.CARD_TYPES[type].name,
                        cornerIcon: window.CARD_TYPES[type].cornerIcon || null
                    });
                    state.players[1].hand = [make('nope', 0), make('skip', 1)];
                });
                window.AI.setDifficulty('hard');
            });

            // Play Attack via real UI click
            await page.locator('#player-hand .card[data-card-type="attack"]').click();
            await page.waitForTimeout(500);

            // Nope modal should open
            await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/);

            // Wait for AI to nope and nope window to auto-resolve (cancelled)
            // AI nope check at ~1s, then auto-close at ~500ms
            await page.waitForTimeout(4000);

            // Check: attack was noped, so no pending attack for next player
            const result = await page.evaluate(() => {
                const s = window.GameState.getState();
                return {
                    pendingAttackForNext: s.pendingAttackForNext || 0,
                    nopeResolved: s.actionLog
                        .filter((e) => e.type === 'NOPE_RESOLVED')
                        .map((e) => e.result)
                };
            });

            // The attack should have been noped
            expect(result.nopeResolved).toContain('cancelled');
            // No pending attack for the next player (the fix prevents queuing before nope)
            expect(result.pendingAttackForNext).toBe(0);
        });
    });

    // ========== Bug 4: AI combos steal before Nope window ==========

    test.describe('Bug 4 — AI combo steal goes through nope window', () => {
        test('human nopes AI two-of-a-kind → stolen card returned', async ({page}) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                aiDifficulty: 'medium',
                handCards: ['nope', 'skip', 'favor'],
                deckCards: [
                    'skip',
                    'attack',
                    'shuffle',
                    'see_the_future',
                    'favor',
                    'skip',
                    'attack',
                    'shuffle',
                    'see_the_future',
                    'favor'
                ]
            });

            const humanHandSize = await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    const make = (type, i) => ({
                        instanceId: 'ai-card-' + i,
                        type: type,
                        emoji: window.CARD_TYPES[type].emoji,
                        name: window.CARD_TYPES[type].name,
                        cornerIcon: window.CARD_TYPES[type].cornerIcon || null
                    });
                    // AI has 2 matching cat cards — triggers two_of_a_kind combo
                    state.players[1].hand = [make('tacocat', 0), make('tacocat', 1)];
                });
                window.UIRenderer.forceRender();
                return window.GameState.getState().players[0].hand.length;
            });

            // Give AI the turn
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

            // Wait for AI to act (1500ms delay) and open nope window
            await page.waitForTimeout(2000);

            // Nope modal should be open (AI played combo)
            await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/, {
                timeout: 5000
            });

            // Human nopes the combo
            await page.locator('#nope-yes-btn').click();
            await page.waitForTimeout(3000); // Wait for nope resolution

            // With bug: AI stole a card BEFORE nope window, noping doesn't return it.
            //   Human hand: started with 3, lost 1 to steal, lost 1 to nope = 1
            // After fix: steal deferred to resolver, noped → no steal.
            //   Human hand: started with 3, lost 1 to nope only = 2
            const humanHandAfter = await page.evaluate(
                () => window.GameState.getState().players[0].hand.length
            );
            expect(humanHandAfter).toBe(humanHandSize - 1); // only lost the nope card
        });
    });

    // ========== Bug 5: AI STF memory not cleared after draws/shuffles ==========

    test.describe('Bug 5 — AI See-the-Future memory cleared after draw', () => {
        test('AI peek memory is cleared after AI draws a card', async ({page}) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                aiDifficulty: 'medium',
                handCards: ['skip', 'attack'],
                deckCards: [
                    'skip',
                    'attack',
                    'shuffle',
                    'see_the_future',
                    'favor',
                    'skip',
                    'attack'
                ]
            });

            // Give AI a see_the_future card (priority 3: deck <= 8 → 7 cards)
            await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    const make = (type, i) => ({
                        instanceId: 'ai-card-' + i,
                        type: type,
                        emoji: window.CARD_TYPES[type].emoji,
                        name: window.CARD_TYPES[type].name,
                        cornerIcon: window.CARD_TYPES[type].cornerIcon || null
                    });
                    state.players[1].hand = [make('see_the_future', 0), make('tacocat', 1)];
                });
            });

            // Give AI the turn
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

            // Wait for AI to play see_the_future (1500ms) + nope auto-close (500ms)
            // Human has no nope card → nope auto-closes with "proceeds"
            await page.waitForTimeout(2500);

            // AI should have peek memory set (nope resolved, resolver called)
            const memoryAfterSee = await page.evaluate(() => window.AI.getPeekMemory(1));
            expect(memoryAfterSee).not.toBeNull();

            // Wait for AI to draw on its next action (scheduleNextAIAction ~1500ms)
            // AI draws at t≈3500ms, which clears peek memory (Bug 5 fix)
            await page.waitForTimeout(2000);

            // After drawing, AI's peek memory should be cleared
            const memoryAfterDraw = await page.evaluate(() => window.AI.getPeekMemory(1));
            expect(memoryAfterDraw).toBeNull();
        });

        test('AI peek memory is cleared after shuffle', async ({page}) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                aiDifficulty: 'medium',
                handCards: ['skip', 'attack', 'shuffle'],
                deckCards: ['skip', 'attack', 'see_the_future', 'favor', 'skip', 'attack']
            });

            // Manually set AI peek memory to test the shuffle-clear path
            // (avoids timing complexity of AI playing see_the_future first)
            await page.evaluate(() => {
                window.AI.rememberPeekedCards(1, [
                    {type: 'skip'},
                    {type: 'attack'},
                    {type: 'see_the_future'}
                ]);
            });

            const memoryBeforeShuffle = await page.evaluate(() => window.AI.getPeekMemory(1));
            expect(memoryBeforeShuffle).not.toBeNull();

            // Human plays shuffle via real UI click
            await page.locator('#player-hand .card[data-card-type="shuffle"]').click();
            await page.waitForTimeout(500);

            // Dismiss nope window (Let It Happen) — nope auto-closes since
            // AI has no nope card, but dismiss manually in case
            const nopeModal = page.locator('#nope-modal');
            for (let i = 0; i < 10; i++) {
                const isActive = await nopeModal
                    .evaluate((el) => el.classList.contains('modal--active'))
                    .catch(() => false);
                if (isActive) {
                    await page.locator('#nope-no-btn').click();
                    await page.waitForTimeout(300);
                    break;
                }
                await page.waitForTimeout(200);
            }
            // Wait for nope to auto-resolve if it hasn't already
            await page.waitForTimeout(1000);

            // After shuffle resolves, AI peek memory should be cleared
            const memoryAfterShuffle = await page.evaluate(() => window.AI.getPeekMemory(1));
            expect(memoryAfterShuffle).toBeNull();
        });
    });
});
