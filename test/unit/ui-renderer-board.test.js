import {describe, it, expect} from 'vitest';
import {getOpponents} from '../../js/modules/10-ui-renderer.js';

describe('Module 10 — Board layout rendering logic', () => {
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

        it('shows every non-viewer player in an all-human game', () => {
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
