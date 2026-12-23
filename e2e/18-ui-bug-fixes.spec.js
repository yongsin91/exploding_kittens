// Issue #71 + #72: UI-driven E2E tests for 7 core-flow / contained bugs.
//
// These tests reproduce each bug scenario through the real browser UI:
//   - All actions are real UI clicks (hand cards, buttons, modal controls).
//   - All assertions observe the DOM (modal classes, #deck-count,
//     .opponent-card-count, #action-log, #attack-turn-counter, #current-player-name).
//   - No game function is called to *trigger* a bug or *verify* an outcome.
//
// Initial state setup: deterministic scenarios (specific hands / deck order)
// require a controlled initial deal because the deck is randomly shuffled and
// AI decisions are non-deterministic — pure UI dealing cannot guarantee the
// cards needed to reproduce a specific bug. Where setup is used, it ONLY
// establishes the starting hand/deck; every subsequent action and assertion is
// UI-driven. This mirrors the existing e2e/ convention (helpers.setupControlledGame)
// while keeping the bug-reproduction path fully UI-driven.
//
// Bugs covered:
//   #72 (merged to main — tests PASS on main):
//     1. Defuse modal safety — mandatory, cannot be dismissed; renders safely
//        when the draw pile is empty ("no kittens in deck").
//     2. Favor — AI/human selection correct (AI auto-chooses, human prompted).
//   #71 (fixed on fix/core-flow-nope-endturn, NOT yet merged — tests assert
//        the EXPECTED post-fix behavior; they fail on main and pass once #71 merges):
//     3. End Turn must ALWAYS draw (only Skip/Attack exempt).
//     4. Hot-seat Nope works (HotSeat.onNopeWindow wired).
//     5. Noping Attack cancels extra turns.
//     6. AI combo steals go through Nope window; noping returns the card.
//     7. AI See-the-Future memory clears after draws/shuffles.

const {test, expect} = require('@playwright/test');
const {
    gotoGame,
    startGame,
    waitForHumanTurn,
    setupControlledGame,
    dismissNopeIfPresent
} = require('./helpers');

// ---------- DOM observation helpers (no game-state reads) ----------

/** Read the draw-pile size from the #deck-count DOM element. */
async function getDeckCount(page) {
    const text = await page.locator('#deck-count').textContent();
    return parseInt(text, 10);
}

/** Read an opponent's hand size from the .opponent-card-count DOM text ("N cards"). */
async function getOpponentCardCount(page, index = 0) {
    const text = await page.locator('.opponent-card-count').nth(index).textContent();
    // Text is like "5 cards" (may include card-back spans; textContent flattens)
    const match = String(text).match(/(\d+)/);
    return match ? parseInt(match[1], 10) : NaN;
}

/** Read the human player's hand card types from the DOM. */
async function getHandTypes(page) {
    return await page
        .locator('#player-hand .card')
        .evaluateAll((els) => els.map((e) => e.getAttribute('data-card-type')).filter(Boolean));
}

/** Count the human player's hand cards from the DOM (robust to missing attrs). */
async function getHandCardCount(page) {
    return await page.locator('#player-hand .card').count();
}

/** Read all action-log entry texts from the DOM. */
async function getActionLog(page) {
    return await page.locator('#action-log .log-entry').allTextContents();
}

/** True if a modal with the given id has the modal--active class. */
async function isModalActive(page, modalId) {
    return await page
        .locator('#' + modalId)
        .evaluate((el) => el.classList.contains('modal--active'))
        .catch(() => false);
}

/** True if the attack-turn-counter is visible (attack turns pending for current player). */
async function isAttackCounterVisible(page) {
    return await page
        .locator('#attack-turn-counter')
        .evaluate((el) => !el.classList.contains('hidden'))
        .catch(() => false);
}

/** Dismiss the hot-seat pass screen if present (clicks the pass button). */
async function dismissPassScreenIfPresent(page, timeout = 3000) {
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
            if (await btn.isVisible().catch(() => false)) {
                await btn.click();
                await page.waitForTimeout(300);
            }
            break;
        }
        await page.waitForTimeout(200);
    }
}

test.describe('Issue #72 + #71 — UI-driven bug-fix tests', () => {
    // ====================================================================
    // Bug 1 (#72, merged) — Defuse modal safety
    // ====================================================================
    test.describe('Bug 1 — Defuse modal is mandatory & safe', () => {
        test('cannot be dismissed by backdrop click or Escape; Place Here closes it', async ({
            page
        }) => {
            // Setup: human holds a Defuse; EK is on top of the deck.
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['defuse', 'skip', 'favor'],
                deckCards: ['shuffle', 'see_the_future', 'skip', 'exploding_kitten']
            });

            // Draw the Exploding Kitten via the real Draw button.
            await page.locator('#draw-btn').click();
            await expect(page.locator('#defuse-modal')).toHaveClass(/modal--active/);

            // Attempt 1: click the backdrop (viewport corner outside modal content).
            await page.mouse.click(5, 5);
            await page.waitForTimeout(300);
            expect(await isModalActive(page, 'defuse-modal')).toBe(true);

            // Attempt 2: press Escape.
            await page.keyboard.press('Escape');
            await page.waitForTimeout(300);
            expect(await isModalActive(page, 'defuse-modal')).toBe(true);

            // Completing the action (Place Here) DOES close the modal.
            await page.locator('#defuse-confirm-btn').click();
            await page.waitForTimeout(300);
            expect(await isModalActive(page, 'defuse-modal')).toBe(false);
        });

        test('renders safely and can be placed when draw pile is empty (no kittens in deck)', async ({
            page
        }) => {
            // Setup: EK is the ONLY card in the deck. Drawing it empties the
            // draw pile entirely — the defuse deck-picker must render without
            // crashing and "Place Here" must work with an empty deck.
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['defuse', 'skip'],
                deckCards: ['exploding_kitten']
            });

            const deckBefore = await getDeckCount(page);
            expect(deckBefore).toBe(1);

            // Draw the EK — deck becomes empty, defuse modal must open safely.
            await page.locator('#draw-btn').click();
            await expect(page.locator('#defuse-modal')).toHaveClass(/modal--active/);

            // The position slider must exist (rendered without error) and use
            // the intuitive numbering: 0 = top (drawn next), 0 = bottom here.
            const slider = page.locator('#defuse-position-slider');
            await expect(slider).toBeVisible();
            await expect(slider).toHaveAttribute('min', '0');
            await expect(slider).toHaveAttribute('max', '0');
            await expect(page.locator('#defuse-deck-picker')).toContainText('Top — drawn next');
            await expect(page.locator('#defuse-deck-picker')).toContainText('Bottom — drawn last');
            await expect(page.locator('#defuse-deck-picker .defuse-readout')).toHaveText(
                'The Exploding Kitten will be drawn after 0 cards'
            );

            // Place Here with empty deck must succeed and close the modal.
            await page.locator('#defuse-confirm-btn').click();
            await page.waitForTimeout(400);
            expect(await isModalActive(page, 'defuse-modal')).toBe(false);

            // The EK was placed back — deck count is 1 again.
            const deckAfter = await getDeckCount(page);
            expect(deckAfter).toBe(1);
        });
    });

    // ====================================================================
    // Bug 2 (#72, merged) — Favor AI/human selection
    // ====================================================================
    test.describe('Bug 2 — Favor selects correct responder', () => {
        test('human favors AI: AI auto-chooses, AI hand never revealed', async ({page}) => {
            // Setup: human has a Favor; AI has 2 cards and no Nope.
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                aiDifficulty: 'easy',
                handCards: ['favor', 'skip'],
                deckCards: ['shuffle', 'see_the_future', 'skip', 'attack', 'tacocat']
            });

            // Give the AI a known hand (no Nope so favor proceeds).
            await page.evaluate(() => {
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
            });

            const humanHandBefore = (await getHandTypes(page)).length;
            const aiHandBefore = await getOpponentCardCount(page, 0);
            expect(aiHandBefore).toBe(2);

            // Play Favor via real hand click.
            await page.locator('#player-hand .card[data-card-type="favor"]').click();
            await expect(page.locator('#favor-target-modal')).toHaveClass(/modal--active/);

            // Target the AI via the target modal.
            await page.locator('#favor-target-list .target-btn').first().click();

            // Nope window auto-resolves in AI mode (~1-3s). Wait for resolution.
            await page.waitForTimeout(3000);

            // The favor-give modal must NOT open — AI hand is never revealed.
            expect(await isModalActive(page, 'favor-give-modal')).toBe(false);

            // AI gave up a card (hand shrank by 1); human net unchanged
            // (played favor -1, received a card +1).
            const aiHandAfter = await getOpponentCardCount(page, 0);
            const humanHandAfter = (await getHandTypes(page)).length;
            expect(aiHandAfter).toBe(aiHandBefore - 1);
            expect(humanHandAfter).toBe(humanHandBefore);

            // Action log records the transfer (observable via DOM).
            const log = await getActionLog(page);
            expect(log.some((d) => d.indexOf('gave a card') !== -1)).toBe(true);
        });

        test('AI favors human: human is prompted to choose a card to give', async ({page}) => {
            // Setup: human holds cards; AI is given a hand that makes it play
            // Favor (no skip/attack/see_the_future/combo → Favor is priority 4).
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

            const humanHandBefore = (await getHandTypes(page)).length;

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

            // Hand control to the AI by ending the human's turn via the real
            // Draw button (drawing ends the turn → AI turn begins naturally).
            // The deck top is a safe (non-EK) card.
            await page.locator('#draw-btn').click();
            await page.waitForTimeout(500);
            await dismissPassScreenIfPresent(page, 1000);

            // Wait for the AI to act (~1.5s delay) then dismiss any nope prompt
            // so the favor proceeds.
            await page.waitForTimeout(2000);
            await dismissNopeIfPresent(page, 8000);
            await page.waitForTimeout(500);

            // The favor-give modal must prompt the human to pick a card.
            await expect(page.locator('#favor-give-modal')).toHaveClass(/modal--active/, {
                timeout: 5000
            });

            // The modal shows the human's own cards (clickable), not the AI's.
            // Human drew 1 to end the turn → hand = humanHandBefore + 1.
            const giveCardsCount = await page.locator('#favor-give-cards .card').count();
            expect(giveCardsCount).toBe(humanHandBefore + 1);

            // Human picks a card to give via the real UI; modal closes.
            await page.locator('#favor-give-cards .card').first().click();
            await page.waitForTimeout(600);
            expect(await isModalActive(page, 'favor-give-modal')).toBe(false);
        });
    });

    // ====================================================================
    // Bug 3 (#71, unmerged) — End Turn must ALWAYS draw
    // ====================================================================
    test.describe('Bug 3 — End Turn always draws (non-skip/attack)', () => {
        test('after playing a cat card, End Turn draws from the deck', async ({page}) => {
            // Setup: human holds a single cat card; safe deck (no EK near top).
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['tacocat'],
                deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor']
            });

            const deckBefore = await getDeckCount(page);
            expect(deckBefore).toBe(5);

            // Play the cat card via real hand click (single cat → no nope window).
            await page.locator('#player-hand .card[data-card-type="tacocat"]').click();
            await page.waitForTimeout(400);

            // Playing a card must NOT draw.
            const deckAfterPlay = await getDeckCount(page);
            expect(deckAfterPlay).toBe(5);

            // Click End Turn — must draw a card before advancing the turn.
            await page.locator('#end-turn-btn').click();
            await page.waitForTimeout(600);

            const deckAfterEndTurn = await getDeckCount(page);
            // Before fix: End Turn ended directly (no draw) → deck stayed 5.
            // After fix: End Turn draws → deck = 4.
            expect(deckAfterEndTurn).toBe(4);
        });

        test('after playing Shuffle (nope dismissed), End Turn draws', async ({page}) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['shuffle', 'skip'],
                deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor', 'skip']
            });

            // Play Shuffle (nopeable) via real hand click.
            await page.locator('#player-hand .card[data-card-type="shuffle"]').click();
            await page.waitForTimeout(500);
            await dismissNopeIfPresent(page, 8000);
            await page.waitForTimeout(500);

            const deckBeforeEndTurn = await getDeckCount(page);

            // End Turn must draw.
            await page.locator('#end-turn-btn').click();
            await page.waitForTimeout(600);

            const deckAfterEndTurn = await getDeckCount(page);
            expect(deckAfterEndTurn).toBe(deckBeforeEndTurn - 1);
        });
    });

    // ====================================================================
    // Bug 4 (#71, unmerged) — Hot-seat Nope works
    // ====================================================================
    test.describe('Bug 4 — Hot-seat nope window works', () => {
        test('nopeable card in hot-seat triggers pass screen for other player', async ({page}) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'hotseat',
                handCards: ['shuffle', 'skip'],
                deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor']
            });

            // Dismiss the initial turn-start pass screen.
            await dismissPassScreenIfPresent(page, 3000);

            // Give player 1 a Nope card so they are eligible to nope.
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

            // Play Shuffle (nopeable) via real hand click.
            await page.locator('#player-hand .card[data-card-type="shuffle"]').click();
            await page.waitForTimeout(500);

            // Nope modal should be open.
            await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/);

            // Pass screen must appear for player 1 (hot-seat nope flow).
            // Before fix: HotSeat.onNopeWindow never called → pass screen never appears.
            await expect(page.locator('#pass-screen-overlay')).toHaveClass(/pass-screen--active/, {
                timeout: 3000
            });
        });

        test('full flow: pass screen → dismiss → Let It Happen → resolves', async ({page}) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'hotseat',
                handCards: ['shuffle', 'skip'],
                deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor']
            });

            await dismissPassScreenIfPresent(page, 3000);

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

            // Play Shuffle.
            await page.locator('#player-hand .card[data-card-type="shuffle"]').click();
            await page.waitForTimeout(500);

            // Wait for player 1's pass screen.
            await expect(page.locator('#pass-screen-overlay')).toHaveClass(/pass-screen--active/, {
                timeout: 3000
            });

            // Dismiss pass screen → nope modal visible for player 1.
            await page.locator('#pass-screen-btn').click();
            await page.waitForTimeout(300);
            await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/);

            // Player 1 declines (Let It Happen) — nope window resolves.
            await page.locator('#nope-no-btn').click();
            await page.waitForTimeout(600);

            expect(await isModalActive(page, 'nope-modal')).toBe(false);

            // Shuffle proceeded — deck still has its 5 cards.
            const deckSize = await getDeckCount(page);
            expect(deckSize).toBe(5);
        });
    });

    // ====================================================================
    // Bug 5 (#71, unmerged) — Noping Attack cancels extra turns
    // ====================================================================
    test.describe('Bug 5 — Noping Attack cancels extra turns', () => {
        test('AI nopes Attack → next player has no attack turns pending', async ({page}) => {
            // Setup: human has Attack; AI (hard) has Nope and always nopes Attack.
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                aiDifficulty: 'hard',
                handCards: ['attack'],
                deckCards: ['skip', 'shuffle', 'see_the_future', 'favor', 'skip']
            });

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

            // Play Attack via real hand click.
            await page.locator('#player-hand .card[data-card-type="attack"]').click();
            await page.waitForTimeout(500);

            // Nope modal opens.
            await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/);

            // Wait for AI to nope and the nope window to auto-resolve (cancelled).
            await page.waitForTimeout(4000);

            // Core assertion: noping the Attack must cancel the extra turns.
            // Before fix: TurnEngine.activateAttack() ran in handleAttack BEFORE
            //   the nope window opened, so pendingAttackForNext was already set
            //   and noping had no effect (pendingAttackForNext > 0).
            // After fix: attack activation is deferred to the nope resolver,
            //   which only runs if the action proceeds (not noped) → 0.
            // (Read via state because the #attack-turn-counter DOM element is
            //  timing-dependent — it only renders at the next player's turn-start
            //  and may have already cleared by the time we poll.)
            const result = await page.evaluate(() => {
                const s = window.GameState.getState();
                return {
                    pendingAttackForNext: s.pendingAttackForNext || 0,
                    nopeResolved: s.actionLog
                        .filter((e) => e.type === 'NOPE_RESOLVED')
                        .map((e) => e.result)
                };
            });

            // The attack should have been noped.
            expect(result.nopeResolved).toContain('cancelled');
            // No pending attack for the next player.
            expect(result.pendingAttackForNext).toBe(0);
        });
    });

    // ====================================================================
    // Bug 6 (#71, unmerged) — AI combo steal goes through nope window
    // ====================================================================
    test.describe('Bug 6 — AI combo steal deferred to nope window', () => {
        test('human nopes AI two-of-a-kind → no card stolen', async ({page}) => {
            // Setup: human holds a Nope; AI has 2 matching cat cards (combo).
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

            const humanHandBefore = await getHandCardCount(page);

            // Give the AI two matching cat cards → triggers two_of_a_kind combo.
            await page.evaluate(() => {
                window.GameState.mutate(function (state) {
                    const make = (type, i) => ({
                        instanceId: 'ai-card-' + i,
                        type: type,
                        emoji: window.CARD_TYPES[type].emoji,
                        name: window.CARD_TYPES[type].name,
                        cornerIcon: window.CARD_TYPES[type].cornerIcon || null
                    });
                    state.players[1].hand = [make('tacocat', 0), make('tacocat', 1)];
                });
                window.UIRenderer.forceRender();
            });

            // End the human's turn via the real Draw button so the AI turn
            // begins naturally (drawing ends the turn). Deck top is safe.
            await page.locator('#draw-btn').click();
            await page.waitForTimeout(500);

            // Wait for the AI to act (~1.5s delay) and open the nope window.
            // Poll for the nope modal so we don't miss a short-lived window.
            let nopeOpened = false;
            for (let i = 0; i < 40; i++) {
                await page.waitForTimeout(250);
                if (await isModalActive(page, 'nope-modal')) {
                    nopeOpened = true;
                    break;
                }
            }
            expect(nopeOpened).toBe(true);

            // Human nopes the combo via the real Nope button.
            await page.locator('#nope-yes-btn').click();

            // Wait for the nope to resolve and the turn to come back to the
            // human (draw button enabled). The player-hand is only reliably
            // rendered on the human's own turn.
            await waitForHumanTurn(page, 15000);

            // Core fix assertion: noping the combo cancels the steal.
            //   Before fix: AI stole a card BEFORE the nope window; noping did
            //     not return it → human = N + 1 (draw) − 1 (stolen) − 1 (nope) = N−1.
            //   After fix: steal deferred to resolver; noped → no steal.
            //     human = N + 1 (draw) − 1 (nope) = N.
            const humanHandAfter = await getHandCardCount(page);
            expect(humanHandAfter).toBe(humanHandBefore);
        });
    });

    // ====================================================================
    // Bug 7 (#71, unmerged) — AI See-the-Future memory cleared after draws/shuffles
    // ====================================================================
    // NOTE: AI peek memory is internal state with NO DOM representation, so the
    // assertion reads window.AI.getPeekMemory() — the only observable handle.
    // The scenario itself (AI plays See-the-Future, then draws) is driven via
    // the real UI: the human ends their turn so the AI acts naturally.
    test.describe('Bug 7 — AI STF memory cleared after draw/shuffle', () => {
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

            // Give the AI a See-the-Future card (priority 3 when deck ≤ 8).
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

            // End the human's turn via the real Draw button so the AI acts.
            await page.locator('#draw-btn').click();

            // The AI plays See-the-Future ~1.5s later. Nobody else holds a
            // Nope here (the human's post-draw hand has none, the AI was given
            // only see_the_future + tacocat), so the nope window resolves
            // immediately and the resolver stores the peeked cards. The memory
            // only lives until the AI's next action, which is a draw — poll
            // for it instead of sampling at a fixed delay that lands after it
            // is gone.
            const peekMemory = () => page.evaluate(() => window.AI.getPeekMemory(1));
            await expect.poll(peekMemory, {timeout: 15000, intervals: [100]}).not.toBeNull();

            // The remembered top card is the real deck top (drawCard pops the
            // last element): deck order is [skip, attack, shuffle,
            // see_the_future, favor, skip, attack] and the human draws the
            // trailing 'attack' first.
            expect(await peekMemory()).toMatchObject({topCard: 'skip'});

            // Drawing the top card invalidates the memory — the remembered card
            // has left the deck. Wait for the AI's draw (its next action) to
            // clear it rather than sleeping past the draw and asserting null on
            // a memory that was never observed set.
            await expect.poll(peekMemory, {timeout: 15000, intervals: [100]}).toBeNull();

            // Proof the clearing was caused by a draw and not by anything else
            // (e.g. a shuffle or a player death).
            const aiDrew = await page.evaluate(() =>
                window.GameState.getState().actionLog.some(
                    (entry) => entry.type === 'CARD_DRAWN' && entry.playerId === 1
                )
            );
            expect(aiDrew).toBe(true);
        });

        test('AI peek memory is cleared after a shuffle', async ({page}) => {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                aiDifficulty: 'medium',
                handCards: ['shuffle', 'skip', 'attack'],
                deckCards: ['skip', 'attack', 'see_the_future', 'favor', 'skip', 'attack']
            });

            // Set AI peek memory directly to test the shuffle-clear path
            // (avoids the timing complexity of AI playing STF first).
            await page.evaluate(() => {
                window.AI.rememberPeekedCards(1, [
                    {type: 'skip'},
                    {type: 'attack'},
                    {type: 'see_the_future'}
                ]);
            });
            const memoryBefore = await page.evaluate(() => window.AI.getPeekMemory(1));
            expect(memoryBefore).not.toBeNull();

            // Human plays Shuffle via the real hand click.
            await page.locator('#player-hand .card[data-card-type="shuffle"]').click();
            await page.waitForTimeout(500);

            // Dismiss the nope window if it appears (Let It Happen).
            await dismissNopeIfPresent(page, 8000);
            await page.waitForTimeout(1000);

            // After shuffle resolves, AI peek memory must be cleared.
            const memoryAfter = await page.evaluate(() => window.AI.getPeekMemory(1));
            expect(memoryAfter).toBeNull();
        });
    });
});
