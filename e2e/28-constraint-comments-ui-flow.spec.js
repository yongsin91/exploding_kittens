// Issue #120 — constraint comments in modules 11–14 and app.js replaced by tests.
// Each test pins a rule that previously existed only as a comment in the source.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, setupControlledGame, dismissNopeIfPresent} = require('./helpers');

async function readActivity(page) {
    return await page.evaluate(() => {
        const state = window.GameState.getState();
        return JSON.stringify({
            drawPile: state.drawPile.length,
            cardsPlayed: state.cardsPlayed.length,
            currentPlayerIndex: state.currentPlayerIndex
        });
    });
}

test.describe('Module 11 — hot-seat privacy screens', () => {
    test('the pass screen covers the favor-give modal until it is dismissed', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'hotseat',
            handCards: ['favor', 'skip'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle']
        });

        await page.evaluate(() => {
            window.HotSeat.hidePassScreen();
            window.GameState.setState({
                activeModal: 'favor-give-modal',
                modalData: {targetPlayerId: 1, requesterId: 0}
            });
            window.HotSeat.showFavorGiveScreen(1);
        });

        await expect(page.locator('#pass-screen-overlay')).toHaveClass(/pass-screen--active/);
        await expect(page.locator('#favor-give-modal')).toHaveClass(/modal--active/);

        // The pass-screen overlay must sit above the already-rendered modal.
        const overlayIsTopmost = await page.evaluate(() => {
            const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
            return !!(el && el.closest('#pass-screen-overlay'));
        });
        expect(overlayIsTopmost).toBe(true);

        await page.locator('#pass-screen-btn').click();
        await expect(page.locator('#pass-screen-overlay')).not.toHaveClass(/pass-screen--active/);
        await expect(page.locator('#favor-give-modal')).toHaveClass(/modal--active/);
    });

    test('a counter-nope re-asks earlier players in the hot-seat queue', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 4,
            gameMode: 'hotseat',
            handCards: ['skip'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle', 'see_the_future']
        });

        await page.evaluate(() => {
            window.HotSeat.hidePassScreen();
            window.GameState.mutate(function (state) {
                for (let id = 1; id <= 3; id++) {
                    state.players[id].hand = [
                        {
                            instanceId: 'nope-' + id,
                            type: 'nope',
                            emoji: window.CARD_TYPES['nope'].emoji,
                            name: window.CARD_TYPES['nope'].name,
                            cornerIcon: null
                        }
                    ];
                }
            });
            window.Nope.openNopeWindow({
                type: 'play-card',
                cardType: 'skip',
                playerId: 0,
                description: 'test action',
                resolver: function () {}
            });
        });

        expect(await page.evaluate(() => window.HotSeat.getPendingNopePlayerId())).toBe(1);

        await page.evaluate(() => window.HotSeat.handleNopeResponse(false));
        expect(await page.evaluate(() => window.HotSeat.getPendingNopePlayerId())).toBe(2);

        // Player 2 nopes. The queue is rebuilt from the alive players minus the
        // noper and the original actor, so player 1 is asked again to counter.
        await page.evaluate(() => window.HotSeat.handleNopeResponse(true));
        expect(await page.evaluate(() => window.HotSeat.getPendingNopePlayerId())).toBe(1);
    });

    test('the current hand is hidden while the pass screen is active', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'hotseat',
            handCards: ['skip', 'attack'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle']
        });

        const visibility = () =>
            page.evaluate(() => document.getElementById('player-hand').style.visibility);

        await page.evaluate(() => {
            window.HotSeat.hidePassScreen();
            window.HotSeat.hideHandForNonCurrentPlayers();
        });
        expect(await visibility()).toBe('');

        await page.evaluate(() => {
            window.HotSeat.showPassScreen('Player 1');
            window.HotSeat.hideHandForNonCurrentPlayers();
        });
        expect(await visibility()).toBe('hidden');

        await page.evaluate(() => {
            window.HotSeat.hidePassScreen();
            window.HotSeat.hideHandForNonCurrentPlayers();
        });
        expect(await visibility()).toBe('');
    });
});

test.describe('Module 12 — event constraints', () => {
    test('the favor card is discarded only when a target is chosen', async ({page}) => {
        await setupControlledGame(page, {
            // 3 players keeps a genuine target choice, so the modal still opens.
            playerCount: 3,
            handCards: ['favor', 'skip', 'attack'],
            deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor'],
            aiHandCards: ['tacocat', 'skip', 'defuse']
        });

        const snapshot = () =>
            page.evaluate(() => {
                const state = window.GameState.getState();
                return {
                    discard: state.discardPile.length,
                    hasFavor: state.players[0].hand.some((card) => card.type === 'favor')
                };
            });

        const before = await snapshot();
        expect(before.hasFavor).toBe(true);

        await page.locator('#player-hand .card[data-card-type="favor"]').click();
        await expect(page.locator('#favor-target-modal')).toHaveClass(/modal--active/);

        const whileChoosing = await snapshot();
        expect(whileChoosing.discard).toBe(before.discard);
        expect(whileChoosing.hasFavor).toBe(true);

        await page.locator('#favor-target-list .target-btn').first().click();
        await page.waitForTimeout(1000);

        const afterTarget = await snapshot();
        expect(afterTarget.discard).toBe(before.discard + 1);
        expect(afterTarget.hasFavor).toBe(false);
    });

    test('the favor-give modal cannot be dismissed without giving a card', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'attack'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle']
        });

        await page.evaluate(() => {
            window.GameState.setState({
                activeModal: 'favor-give-modal',
                modalData: {targetPlayerId: 0, requesterId: 1}
            });
        });
        await expect(page.locator('#favor-give-modal')).toHaveClass(/modal--active/);

        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        await page.locator('#favor-give-modal .modal-overlay').click({position: {x: 5, y: 5}});
        await page.waitForTimeout(200);
        await page.evaluate(() => window.GameApp.closeModal('favor-give-modal'));
        await page.waitForTimeout(200);

        expect(await page.evaluate(() => window.GameState.getState().activeModal)).toBe(
            'favor-give-modal'
        );
        await expect(page.locator('#favor-give-modal')).toHaveClass(/modal--active/);
    });
});

test.describe('Modules 12–14 — AI favor hand-off', () => {
    test('the AI turn waits for the human card and resumes afterwards', async ({page}) => {
        await setupControlledGame(page, {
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
                state.currentPlayerIndex = 1;
                state.turnPhase = 'action';
                state.cardsPlayed = [];
                state.activeModal = null;
                state.nopeWindowActive = false;
            });
            window.AIController.handleAITurn(1);
        });

        await page.waitForTimeout(2000);
        await dismissNopeIfPresent(page, 8000);
        await expect(page.locator('#favor-give-modal')).toHaveClass(/modal--active/, {
            timeout: 5000
        });

        // While the modal is open no further AI action may be scheduled.
        const waiting = await readActivity(page);
        await page.waitForTimeout(2500);
        expect(await readActivity(page)).toBe(waiting);

        // Giving the card resumes the AI turn, which then moves the game on.
        await page.locator('#favor-give-cards .card[data-card-type="attack"]').click();
        await page.waitForFunction(
            (previous) => {
                const state = window.GameState.getState();
                const now = JSON.stringify({
                    drawPile: state.drawPile.length,
                    cardsPlayed: state.cardsPlayed.length,
                    currentPlayerIndex: state.currentPlayerIndex
                });
                return now !== previous;
            },
            waiting,
            {timeout: 10000}
        );
    });
});

test.describe('Module 13 — turn order', () => {
    test('AI mode always starts with the human; hot-seat uses the random index', async ({page}) => {
        await gotoGame(page);
        await page.evaluate(() => {
            Math.random = () => 0.9;
        });
        await startGame(page, {playerCount: 3, gameMode: 'ai'});
        expect(await page.evaluate(() => window.GameState.getState().currentPlayerIndex)).toBe(0);

        await gotoGame(page);
        await page.evaluate(() => {
            Math.random = () => 0.9;
        });
        await startGame(page, {playerCount: 3, gameMode: 'hotseat'});
        expect(await page.evaluate(() => window.GameState.getState().currentPlayerIndex)).toBe(2);
    });

    test('attack turns keep the same player until they are exhausted', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['skip', 'attack'],
            deckCards: ['skip', 'attack', 'shuffle', 'see_the_future', 'favor']
        });

        const firstEnd = await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.currentPlayerIndex = 0;
                state.attackTurnsRemaining = 3;
                state.pendingAttackForNext = 0;
            });
            window.GameFlow.handleTurnEnd();
            const state = window.GameState.getState();
            return {current: state.currentPlayerIndex, remaining: state.attackTurnsRemaining};
        });
        expect(firstEnd).toEqual({current: 0, remaining: 2});

        const lastEnd = await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.currentPlayerIndex = 0;
                state.attackTurnsRemaining = 1;
                state.pendingAttackForNext = 0;
            });
            window.GameFlow.handleTurnEnd();
            const state = window.GameState.getState();
            return {current: state.currentPlayerIndex, remaining: state.attackTurnsRemaining};
        });
        expect(lastEnd).toEqual({current: 1, remaining: 0});
    });
});

test.describe('App — window compatibility layer', () => {
    test('every module the E2E suite drives is exposed on window', async ({page}) => {
        await gotoGame(page);

        const missing = await page.evaluate(() => {
            const names = [
                'CARD_TYPES',
                'DECK_COMPOSITION',
                'COMBO_TYPES',
                'GAME_CONFIG',
                'debug',
                'Deck',
                'GameState',
                'Player',
                'TurnEngine',
                'CardEffects',
                'Combo',
                'Nope',
                'AI',
                'UIRenderer',
                'HotSeat',
                'Events',
                'GameFlow',
                'AIController',
                'GameApp'
            ];
            return names.filter((name) => typeof window[name] === 'undefined');
        });
        expect(missing).toEqual([]);
    });
});
