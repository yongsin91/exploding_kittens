import {describe, it, expect} from 'vitest';
import './setup.js';
import {makeCard, makeCards} from './setup.js';
import {getComboCandidateIds, getComboHighlightKey} from '../../js/modules/ui/combo-highlight.js';

describe('Module 10 — Combo hint highlight (#299)', () => {
    describe('getComboCandidateIds()', () => {
        it('returns the two pair instances, not every duplicate', () => {
            const cards = [makeCard('tacocat', 1), makeCard('tacocat', 2)];

            expect(getComboCandidateIds(cards)).toEqual(['tacocat-1', 'tacocat-2']);
        });

        it('returns only the three instances used by three of a kind', () => {
            const cards = makeCards('tacocat', 4);

            expect(getComboCandidateIds(cards)).toEqual(['tacocat-1', 'tacocat-2', 'tacocat-3']);
        });

        it('returns the first five unique cats for five different', () => {
            const cards = [
                makeCard('tacocat', 1),
                makeCard('cattermelon', 1),
                makeCard('hairy_potato_cat', 1),
                makeCard('beard_cat', 1),
                makeCard('rainbow_cat', 1),
                makeCard('tacocat', 2)
            ];

            expect(getComboCandidateIds(cards)).toEqual([
                'tacocat-1',
                'cattermelon-1',
                'hairy_potato_cat-1',
                'beard_cat-1',
                'rainbow_cat-1'
            ]);
        });

        it('returns an empty list when no combo exists', () => {
            expect(getComboCandidateIds([makeCard('skip', 1), makeCard('attack', 1)])).toEqual([]);
            expect(getComboCandidateIds([])).toEqual([]);
            expect(getComboCandidateIds(null)).toEqual([]);
        });
    });

    describe('getComboHighlightKey()', () => {
        it('includes the current player and every hand instance', () => {
            const state = {
                currentPlayerIndex: 1,
                players: [
                    {hand: [makeCard('skip', 1)]},
                    {hand: [makeCard('tacocat', 1), makeCard('tacocat', 2)]}
                ]
            };

            expect(getComboHighlightKey(state)).toBe('1:tacocat-1,tacocat-2');
        });

        it('changes when the hand or the current player changes', () => {
            const hand = [makeCard('tacocat', 1), makeCard('tacocat', 2)];
            const state = {currentPlayerIndex: 0, players: [{hand}]};

            const initial = getComboHighlightKey(state);
            state.players[0].hand = hand.slice(0, 1);
            const afterHandChange = getComboHighlightKey(state);
            state.currentPlayerIndex = 1;
            state.players.push({hand: []});
            const afterTurnChange = getComboHighlightKey(state);

            expect(afterHandChange).not.toBe(initial);
            expect(afterTurnChange).not.toBe(afterHandChange);
            expect(getComboHighlightKey(null)).toBe('');
        });
    });
});
