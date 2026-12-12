// Regression test for Issue #2: See the Future leaks card info before Nope resolution
// Verifies that the peek modal does NOT open until nope resolution succeeds.

const {test, expect} = require('@playwright/test');
const {setupControlledGame, getGameState, dismissNopeIfPresent} = require('./helpers');

test.describe('See the Future — Nope info leak (Issue #2)', () => {
    test('peek modal is never set before nope window opens', async ({page}) => {
        // Before the fix, handleSeeTheFuture called setState({activeModal:'peek-modal'})
        // before openNopeWindow set it to 'nope-modal'. Even though the browser
        // didn't repaint between the two synchronous setState calls, the game
        // STATE was briefly 'peek-modal' with the peeked cards in modalData.
        //
        // This test subscribes a state observer BEFORE playing the card and
        // records every activeModal transition. It verifies 'peek-modal' never
        // appears in the sequence before 'nope-modal'.
        await setupControlledGame(page, {
            handCards: ['see_the_future', 'defuse', 'nope', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle']
        });

        // Install a state observer that records all activeModal transitions
        await page.evaluate(() => {
            window.__modalLog = [];
            window.GameState.subscribe(function (state) {
                if (state.activeModal !== window.__lastLoggedModal) {
                    window.__modalLog.push(state.activeModal);
                    window.__lastLoggedModal = state.activeModal;
                }
            });
        });

        // Play see the future
        const seeFutureCard = page
            .locator('#player-hand .card[data-card-type="see_the_future"]')
            .first();
        await seeFutureCard.click();

        // Wait for nope window to appear
        await page.waitForTimeout(500);

        // Read the modal log
        const modalLog = await page.evaluate(() => window.__modalLog);

        // The first modal should be 'nope-modal', NOT 'peek-modal'
        // If the bug exists, 'peek-modal' will appear before 'nope-modal'
        const peekBeforeNope =
            modalLog.indexOf('peek-modal') !== -1 &&
            modalLog.indexOf('peek-modal') < modalLog.indexOf('nope-modal');
        expect(peekBeforeNope).toBe(false);

        // Clean up
        await dismissNopeIfPresent(page, 5000);
    });

    test('noped see the future does NOT show peek modal', async ({page}) => {
        // Core regression: if See the Future is noped, the player must NOT
        // see the top 3 cards — the peek modal must never open.
        await setupControlledGame(page, {
            handCards: ['see_the_future', 'defuse', 'skip', 'attack', 'favor'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle']
        });

        // Give the AI player (player 1) a single nope card so it can nope
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const aiPlayer = state.players.find((p) => p.isAI);
                if (aiPlayer) {
                    const def = window.CARD_TYPES['nope'];
                    aiPlayer.hand.push({
                        instanceId: 'ai-nope-card-0',
                        type: 'nope',
                        emoji: def.emoji,
                        name: def.name,
                        cornerIcon: def.cornerIcon || null
                    });
                }
            });
        });

        // Install a state observer to track all modal transitions
        await page.evaluate(() => {
            window.__modalLog = [];
            window.GameState.subscribe(function (state) {
                if (state.activeModal !== window.__lastLoggedModal) {
                    window.__modalLog.push(state.activeModal);
                    window.__lastLoggedModal = state.activeModal;
                }
            });
        });

        // Play see the future
        const seeFutureCard = page
            .locator('#player-hand .card[data-card-type="see_the_future"]')
            .first();
        await seeFutureCard.click();

        // Wait for the nope window to open
        await page.waitForTimeout(300);

        // Nope the action via the AI player (before the AI auto-resolves at ~1s)
        const noped = await page.evaluate(() => {
            const aiPlayer = window.GameState.getState().players.find((p) => p.isAI);
            if (aiPlayer) {
                return window.Nope.playNope(aiPlayer.id);
            }
            return false;
        });
        expect(noped).toBe(true);

        // Wait for the nope window to auto-close and resolve
        // (scheduleAINopeChecks sets a 1s timeout for counter-noping)
        const nopeModal = page.locator('#nope-modal');
        for (let i = 0; i < 20; i++) {
            await page.waitForTimeout(300);
            const nopeActive = await nopeModal
                .evaluate((el) => el.classList.contains('modal--active'))
                .catch(() => false);
            if (!nopeActive) break;
        }
        // Extra buffer for resolution
        await page.waitForTimeout(500);

        // The peek modal must NOT be active — the action was noped
        const peekModal = page.locator('#peek-modal');
        const isPeekActive = await peekModal.evaluate((el) =>
            el.classList.contains('modal--active')
        );
        expect(isPeekActive).toBe(false);

        // Verify 'peek-modal' never appeared in the modal log at all
        const modalLog = await page.evaluate(() => window.__modalLog);
        expect(modalLog).not.toContain('peek-modal');

        // Verify the game state confirms no peek modal
        const state = await getGameState(page);
        expect(state.activeModal).not.toBe('peek-modal');
    });

    test('see the future still opens peek modal when NOT noped', async ({page}) => {
        // Positive control: after the fix, the resolver should still open
        // the peek modal when the action proceeds (not noped).
        await setupControlledGame(page, {
            handCards: ['see_the_future', 'defuse', 'nope', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle']
        });

        const seeFutureCard = page
            .locator('#player-hand .card[data-card-type="see_the_future"]')
            .first();
        await seeFutureCard.click();

        // Dismiss the nope window (Let It Happen) so the action proceeds
        const peekModal = page.locator('#peek-modal');
        let opened = false;
        for (let i = 0; i < 20; i++) {
            await page.waitForTimeout(500);
            const isActive = await peekModal.evaluate((el) =>
                el.classList.contains('modal--active')
            );
            if (isActive) {
                opened = true;
                break;
            }
            const nopeActive = await page
                .locator('#nope-modal')
                .evaluate((el) => el.classList.contains('modal--active'))
                .catch(() => false);
            if (nopeActive) {
                const letItBtn = page.locator('#nope-no-btn');
                if (await letItBtn.isVisible()) {
                    await letItBtn.click();
                    await page.waitForTimeout(300);
                }
            }
        }
        expect(opened).toBe(true);
    });
});
