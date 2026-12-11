// Issue #19: Attack Turn Counter E2E Tests
// Verifies visual indicator shows "⚔️ N turns remaining" when under attack,
// with correct color-coding, and hides when attackTurnsRemaining is 0.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn} = require('./helpers');

test.describe('Attack Turn Counter (Issue #19)', () => {
    test('indicator is hidden when attackTurnsRemaining is 0', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        const counter = page.locator('#attack-turn-counter');
        await expect(counter).toHaveClass(/hidden/);
    });

    test('shows "⚔️ 1 turn remaining" with green class for 1 turn', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.attackTurnsRemaining = 1;
            });
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(300);

        const counter = page.locator('#attack-turn-counter');
        await expect(counter).not.toHaveClass(/hidden/);
        await expect(counter).toHaveText('⚔️ 1 turn remaining');
        await expect(counter).toHaveClass(/attack-turn-counter--green/);
    });

    test('shows "⚔️ 2 turns remaining" with yellow class for 2 turns', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.attackTurnsRemaining = 2;
            });
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(300);

        const counter = page.locator('#attack-turn-counter');
        await expect(counter).not.toHaveClass(/hidden/);
        await expect(counter).toHaveText('⚔️ 2 turns remaining');
        await expect(counter).toHaveClass(/attack-turn-counter--yellow/);
    });

    test('shows "⚔️ 3 turns remaining" with red class for 3 turns', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.attackTurnsRemaining = 3;
            });
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(300);

        const counter = page.locator('#attack-turn-counter');
        await expect(counter).not.toHaveClass(/hidden/);
        await expect(counter).toHaveText('⚔️ 3 turns remaining');
        await expect(counter).toHaveClass(/attack-turn-counter--red/);
    });

    test('shows red class for 4+ turns (high count)', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.attackTurnsRemaining = 5;
            });
            window.UIRenderer.forceRender();
        });

        await page.waitForTimeout(300);

        const counter = page.locator('#attack-turn-counter');
        await expect(counter).not.toHaveClass(/hidden/);
        await expect(counter).toHaveText('⚔️ 5 turns remaining');
        await expect(counter).toHaveClass(/attack-turn-counter--red/);
    });

    test('indicator disappears when attackTurnsRemaining returns to 0', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Set attack turns
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.attackTurnsRemaining = 2;
            });
            window.UIRenderer.forceRender();
        });
        await page.waitForTimeout(300);

        const counter = page.locator('#attack-turn-counter');
        await expect(counter).not.toHaveClass(/hidden/);

        // Clear attack turns
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.attackTurnsRemaining = 0;
            });
            window.UIRenderer.forceRender();
        });
        await page.waitForTimeout(300);

        await expect(counter).toHaveClass(/hidden/);
    });

    test('indicator shows during AI player turn under attack', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        // Set current player to AI and give them attack turns
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const aiPlayer = state.players.find((p) => p.isAI);
                if (aiPlayer) {
                    state.currentPlayerIndex = aiPlayer.id;
                }
                state.attackTurnsRemaining = 2;
                state.turnPhase = 'action';
                state.activeModal = null;
                state.nopeWindowActive = false;
            });
            window.UIRenderer.forceRender();
        });
        await page.waitForTimeout(300);

        const counter = page.locator('#attack-turn-counter');
        await expect(counter).not.toHaveClass(/hidden/);
        await expect(counter).toHaveText('⚔️ 2 turns remaining');
        await expect(counter).toHaveClass(/attack-turn-counter--yellow/);
    });
});
