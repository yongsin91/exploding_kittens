import {describe, it, expect, beforeEach} from 'vitest';
import './setup.js';
import {GameState, Player} from './setup.js';

describe('Module 04 — Player', () => {
    beforeEach(() => {
        GameState.reset();
    });

    it('creates a player with the documented fields and initial values', () => {
        const player = Player.createPlayer(2, 'Bob', true);

        expect(player).toMatchObject({
            id: 2,
            name: 'Bob',
            isAI: true,
            isHuman: false,
            isAlive: true,
            isEliminated: false,
            turnCount: 0,
            consecutiveAttackTurns: 0,
            hasTakenTurn: false,
            lastCardPlayedAt: null
        });
        expect(player.hand).toEqual([]);
        expect(player.stats).toEqual({
            cardsPlayed: 0,
            cardsDrawn: 0,
            combosUsed: 0,
            nopesPlayed: 0,
            timesEliminated: 0
        });
        expect(Number.isNaN(Date.parse(player.joinedAt))).toBe(false);
    });

    it('exposes stats counters that start at zero and are only bumped by gameplay', () => {
        GameState.mutate((state) => {
            state.players = [Player.createPlayer(0, 'Alice'), Player.createPlayer(1, 'Bob', true)];
            state.players[1].hand.push({instanceId: 'skip-1', type: 'skip'});
        });

        Player.killPlayer(1);
        const killed = GameState.getState().players[1];

        expect(killed.stats.timesEliminated).toBe(1);
        expect(killed.stats.cardsPlayed).toBe(0);
        expect(killed.stats.combosUsed).toBe(0);
        expect(killed.isAlive).toBe(false);
        expect(killed.hand).toEqual([]);
    });
});
