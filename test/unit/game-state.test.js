import {describe, it, expect, beforeEach, afterEach} from 'vitest';
import './setup.js';
import {GameState, GAME_CONFIG, Player} from './setup.js';

const WINDOW_CONFIG = window.GAME_CONFIG;

function setWindowDebug(debug) {
    window.GAME_CONFIG = Object.assign({}, GAME_CONFIG, {DEBUG: debug});
}

describe('Module 03 — Game State', () => {
    beforeEach(() => {
        window.GAME_CONFIG = WINDOW_CONFIG;
        GameState.reset();
    });

    afterEach(() => {
        window.GAME_CONFIG = WINDOW_CONFIG;
    });

    describe('initial state', () => {
        it('starts in the action turn phase with no animation or attack state', () => {
            const state = GameState.getState();

            expect(state.turnPhase).toBe('action');
            expect(state.lastPlayedCardId).toBeNull();
            expect(state.lastDrawnCardId).toBeNull();
            expect(state.lastStolenCardId).toBeNull();
            expect(state.lastStolenFromPlayerId).toBeNull();
            expect(state.lastStolenFromDiscard).toBe(false);
            expect(state.attackTurnsRemaining).toBe(0);
        });

        it('is not under attack while attackTurnsRemaining is 0', () => {
            expect(GameState.getState().attackTurnsRemaining).toBe(0);

            GameState.mutate((state) => {
                state.attackTurnsRemaining = 2;
            });

            expect(GameState.getState().attackTurnsRemaining).toBe(2);
        });
    });

    describe('dev-mode snapshot', () => {
        it('returns a frozen deep clone of the whole live state', () => {
            GameState.mutate((state) => {
                state.players = [Player.createPlayer(0, 'Alice')];
                state.players[0].hand.push({instanceId: 'skip-1', type: 'skip'});
                state.modalData = {peekedCards: [{instanceId: 'nope-1', type: 'nope'}]};
            });

            const live = GameState.getState();
            setWindowDebug(true);
            const snapshot = GameState.getState();

            expect(Object.isFrozen(snapshot)).toBe(true);
            expect(Object.isFrozen(snapshot.players)).toBe(true);
            expect(Object.isFrozen(snapshot.players[0].hand)).toBe(true);
            expect(Object.isFrozen(snapshot.modalData.peekedCards)).toBe(true);

            expect(snapshot).not.toBe(live);
            expect(snapshot.players[0].hand[0]).not.toBe(live.players[0].hand[0]);
            expect(snapshot.modalData).toEqual({
                peekedCards: [{instanceId: 'nope-1', type: 'nope'}]
            });
            expect(snapshot.players[0].hand).toEqual(live.players[0].hand);
        });

        it('honours window.GAME_CONFIG over the imported config', () => {
            expect(Object.isFrozen(GameState.getState())).toBe(false);

            setWindowDebug(true);
            expect(Object.isFrozen(GameState.getState())).toBe(true);

            setWindowDebug(false);
            expect(Object.isFrozen(GameState.getState())).toBe(false);
        });
    });

    describe('observer contract', () => {
        it('notifies observers for mutate() and setState() but not for direct writes', () => {
            const calls = [];
            const unsubscribe = GameState.subscribe(() => calls.push(1));

            GameState.mutate((state) => {
                state.turnPhase = 'draw';
            });
            GameState.setState({turnPhase: 'action'});
            GameState.getState().turnPhase = 'resolve';

            unsubscribe();

            expect(calls).toHaveLength(2);
            expect(GameState.getState().turnPhase).toBe('resolve');
        });
    });
});
