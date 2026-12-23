import {describe, it, expect} from 'vitest';
import {getDisplayCard, getOpponents} from '../../js/modules/10-ui-renderer.js';

function makeCard(type, instanceId) {
    return {type, instanceId, name: type, emoji: '', cornerIcon: null};
}

describe('Module 10 — Board layout rendering logic', () => {
    describe('getDisplayCard', () => {
        it('returns null without state', () => {
            expect(getDisplayCard(null)).toBeNull();
            expect(getDisplayCard(undefined)).toBeNull();
        });

        it('returns null when nothing has been discarded yet', () => {
            expect(getDisplayCard({discardPile: []})).toBeNull();
            expect(getDisplayCard({})).toBeNull();
        });

        it('shows the top of the discard pile as the last played card', () => {
            const top = makeCard('skip', 'skip-1');
            const state = {
                discardPile: [makeCard('attack', 'attack-1'), top],
                lastPlayedCardId: 'skip-1'
            };

            expect(getDisplayCard(state)).toBe(top);
        });

        it('still shows the discard top when no lastPlayedCardId is recorded', () => {
            const top = makeCard('favor', 'favor-1');
            const state = {discardPile: [top], lastPlayedCardId: null};

            expect(getDisplayCard(state)).toBe(top);
        });

        it('does not mutate the discard pile', () => {
            const state = {discardPile: [makeCard('nope', 'nope-1')]};
            const snapshot = state.discardPile.slice();

            getDisplayCard(state);

            expect(state.discardPile).toEqual(snapshot);
        });
    });

    describe('getOpponents', () => {
        it('shows every AI player at the top regardless of whose turn it is', () => {
            const players = [
                {id: 0, name: 'Human', isAI: false},
                {id: 1, name: 'AI-1', isAI: true},
                {id: 2, name: 'AI-2', isAI: true}
            ];
            const state = {players, currentPlayerIndex: 1};

            expect(getOpponents(state).map((p) => p.id)).toEqual([1, 2]);
        });

        it('shows every non-current player in hot-seat mode', () => {
            const players = [
                {id: 0, name: 'P1', isAI: false},
                {id: 1, name: 'P2', isAI: false},
                {id: 2, name: 'P3', isAI: false}
            ];
            const state = {players, currentPlayerIndex: 1};

            expect(getOpponents(state).map((p) => p.id)).toEqual([0, 2]);
        });

        it('returns an empty list for an empty state', () => {
            expect(getOpponents(null)).toEqual([]);
            expect(getOpponents({players: []})).toEqual([]);
        });
    });
});
