import {describe, it, expect, beforeEach, afterEach, vi} from 'vitest';
import './setup.js';
import {GAME_CONFIG, GameState, Player, Nope, giveHand, makeCard} from './setup.js';

function openShuffleNopeWindow() {
    return Nope.openNopeWindow({
        type: 'card',
        cardType: 'shuffle',
        playerId: 0,
        description: 'Player 1 played Shuffle!',
        cards: [makeCard('shuffle')],
        resolver: function () {}
    });
}

function setupPlayersWithFlags(flags) {
    GameState.reset();
    flags.forEach(function (isAI, i) {
        const player = Player.createPlayer(i, `Player ${i + 1}`, isAI);
        GameState.mutate(function (state) {
            state.players.push(player);
        });
    });
}

describe('Module 08 — Nope window expiry', () => {
    afterEach(() => {
        Nope.closeNopeWindow();
        vi.useRealTimers();
    });

    describe('hard expiry timer', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        it('auto-closes an open window after NOPE_WINDOW_DURATION_MS when AI players are alive', () => {
            setupPlayersWithFlags([false, true, false]);
            giveHand(1, ['nope']);
            giveHand(2, ['nope']);

            expect(openShuffleNopeWindow()).toBe(true);
            expect(Nope.isNopeWindowActive()).toBe(true);

            vi.advanceTimersByTime(GAME_CONFIG.NOPE_WINDOW_DURATION_MS);

            expect(Nope.isNopeWindowActive()).toBe(false);
        });

        it('does not arm the timer in an all-human game (HotSeat owns the lifecycle)', () => {
            setupPlayersWithFlags([false, false, false]);
            giveHand(1, ['nope']);

            expect(openShuffleNopeWindow()).toBe(true);
            expect(Nope.isNopeWindowActive()).toBe(true);

            vi.advanceTimersByTime(GAME_CONFIG.NOPE_WINDOW_DURATION_MS * 3);

            expect(Nope.isNopeWindowActive()).toBe(true);
            expect(Nope.getPendingAction()).not.toBeNull();
        });
    });
});
