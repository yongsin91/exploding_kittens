import {describe, it, expect} from 'vitest';
import {sortHandForDisplay} from '../../js/modules/10-ui-renderer.js';

/**
 * Build a minimal card instance matching the shape produced by 04-player.js.
 * @param {string} type
 * @param {string} instanceId
 * @returns {{instanceId: string, type: string}}
 */
function card(type, instanceId) {
    return {instanceId, type};
}

function typesOf(cards) {
    return cards.map(function (c) {
        return c.type;
    });
}

describe('Module 10 — sortHandForDisplay (#228)', () => {
    it('groups identical card types adjacently', () => {
        const hand = [
            card('tacocat', 'tc-1'),
            card('defuse', 'df-1'),
            card('tacocat', 'tc-2'),
            card('skip', 'sk-1'),
            card('tacocat', 'tc-3')
        ];

        const sorted = sortHandForDisplay(hand);

        expect(typesOf(sorted)).toEqual(['defuse', 'skip', 'tacocat', 'tacocat', 'tacocat']);
    });

    it('groups every duplicated type, not only the first one found', () => {
        const hand = [
            card('nope', 'no-1'),
            card('skip', 'sk-1'),
            card('nope', 'no-2'),
            card('skip', 'sk-2'),
            card('defuse', 'df-1'),
            card('skip', 'sk-3')
        ];

        const sorted = sortHandForDisplay(hand);

        // Every run of a type is contiguous.
        const seen = new Set();
        let previous = null;
        sorted.forEach(function (c) {
            if (c.type !== previous) {
                expect(seen.has(c.type)).toBe(false);
                seen.add(c.type);
                previous = c.type;
            }
        });
        expect(typesOf(sorted)).toEqual(['defuse', 'nope', 'nope', 'skip', 'skip', 'skip']);
    });

    it('breaks ties by instanceId so the order is deterministic', () => {
        const hand = [card('tacocat', 'tc-3'), card('tacocat', 'tc-1'), card('tacocat', 'tc-2')];

        expect(sortHandForDisplay(hand).map((c) => c.instanceId)).toEqual(['tc-1', 'tc-2', 'tc-3']);
        // Sorting a differently-ordered copy of the same hand gives the same result.
        expect(sortHandForDisplay([...hand].reverse()).map((c) => c.instanceId)).toEqual([
            'tc-1',
            'tc-2',
            'tc-3'
        ]);
    });

    it('does not mutate the input array or its order', () => {
        const hand = [card('skip', 'sk-1'), card('defuse', 'df-1'), card('skip', 'sk-2')];
        const snapshot = hand.slice();

        const sorted = sortHandForDisplay(hand);

        expect(hand).toEqual(snapshot);
        expect(sorted).not.toBe(hand);
        expect(sorted.map((c) => c.instanceId)).toEqual(['df-1', 'sk-1', 'sk-2']);
    });

    it('handles an empty hand', () => {
        expect(sortHandForDisplay([])).toEqual([]);
    });

    it('handles a single-card hand', () => {
        const hand = [card('favor', 'fa-1')];
        expect(sortHandForDisplay(hand)).toEqual(hand);
    });

    it('does not crash on cards with an unknown type', () => {
        const hand = [card('mystery_card', 'my-1'), card('defuse', 'df-1')];
        expect(typesOf(sortHandForDisplay(hand))).toEqual(['defuse', 'mystery_card']);
    });
});
