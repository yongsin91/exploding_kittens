// Task 13: Card Play/Draw Animations E2E Tests (Issue #23)
// Verifies CSS animation classes are applied for card play, draw, elimination, and draw button pulse.
// Uses startGame + waitForHumanTurn + page.evaluate for controlled state (not setupControlledGame).

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn} = require('./helpers');

test.describe('Card Play/Draw Animations (Issue #23)', () => {
    test("1. Draw button has draw-btn--pulse class when it is the player's turn", async ({
        page
    }) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai', aiDifficulty: 'easy'});
        await waitForHumanTurn(page);

        const drawBtn = page.locator('#draw-btn');
        await expect(drawBtn).toHaveClass(/draw-btn--pulse/);
    });

    test('2. Draw button loses pulse class when disabled', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai', aiDifficulty: 'easy'});
        await waitForHumanTurn(page);

        const drawBtn = page.locator('#draw-btn');
        // Confirm pulse is active first
        await expect(drawBtn).toHaveClass(/draw-btn--pulse/);

        // Disable drawing by activating the nope window — draw button should lose pulse
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.nopeWindowActive = true;
            });
            window.UIRenderer.forceRender();
        });

        await expect(drawBtn).toBeDisabled();
        await expect(drawBtn).not.toHaveClass(/draw-btn--pulse/);
    });

    test('3. Played card has card--slide-to-discard animation class', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai', aiDifficulty: 'easy'});
        await waitForHumanTurn(page);

        // Simulate a card being played: push to discard, set lastPlayedCardId, re-render
        await page.evaluate(() => {
            const cardDef = window.CARD_TYPES['shuffle'];
            const fakeCard = {
                instanceId: 'anim-test-played',
                type: 'shuffle',
                emoji: cardDef.emoji,
                name: cardDef.name,
                cornerIcon: cardDef.cornerIcon || null
            };
            window.GameState.mutate(function (state) {
                state.discardPile.push(fakeCard);
                state.lastPlayedCardId = 'anim-test-played';
            });
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(100);
        const discardCard = page.locator('#discard-pile .card');
        await expect(discardCard).toHaveClass(/card--slide-to-discard/);
    });

    test('4. Drawn card has card--slide-to-hand animation class', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai', aiDifficulty: 'easy'});
        await waitForHumanTurn(page);

        // Simulate a card being drawn: add to human player's hand, set lastDrawnCardId, re-render
        await page.evaluate(() => {
            const cardDef = window.CARD_TYPES['skip'];
            const fakeCard = {
                instanceId: 'anim-test-drawn',
                type: 'skip',
                emoji: cardDef.emoji,
                name: cardDef.name,
                cornerIcon: cardDef.cornerIcon || null
            };
            window.GameState.mutate(function (state) {
                const human = state.players.find(function (p) {
                    return p.isHuman;
                });
                if (human) {
                    human.hand.push(fakeCard);
                }
                state.lastDrawnCardId = 'anim-test-drawn';
            });
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(100);
        const drawnCard = page.locator('#player-hand .card[data-instance-id="anim-test-drawn"]');
        await expect(drawnCard).toHaveClass(/card--slide-to-hand/);
    });

    test('5. Eliminated player panel has opponent-panel--eliminated class', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 3, gameMode: 'ai', aiDifficulty: 'easy'});
        await waitForHumanTurn(page);

        // Eliminate an AI opponent via direct state mutation
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const aiPlayer = state.players.find(function (p) {
                    return p.isAI;
                });
                if (aiPlayer) {
                    aiPlayer.isAlive = false;
                }
            });
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(100);
        const eliminatedPanel = page.locator('.opponent-panel--eliminated');
        await expect(eliminatedPanel).toHaveCount(1);
    });

    test('6. Opponent panel has CSS transition property for opacity', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai', aiDifficulty: 'easy'});
        await waitForHumanTurn(page);

        // Check the computed transition style includes 'opacity'
        const transitionProp = await page.evaluate(() => {
            const panel = document.querySelector('.opponent-panel');
            if (!panel) return null;
            return window.getComputedStyle(panel).transitionProperty;
        });

        expect(transitionProp).not.toBeNull();
        expect(transitionProp).toContain('opacity');
    });
});
