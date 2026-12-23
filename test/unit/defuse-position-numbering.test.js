/**
 * Issue #150 — defuse deck-position numbering must be intuitive.
 *
 * Public convention after the fix: `position` counts cards from the TOP of the
 * deck. Position 0 = top = the next card drawn; position deckSize = bottom =
 * the last card drawn. The internal translation to an array index happens
 * inside `TurnEngine.placeExplodingKitten` (one seam only).
 *
 * Cards are drawn with `drawPile.pop()`, so the array end is the top of the
 * deck. These tests describe the convention through draw order rather than raw
 * indices where possible, so they stay meaningful even if the storage flips.
 */

import {describe, it, expect, beforeEach} from 'vitest';
import {AI, GameState, TurnEngine, setupPlayers, setupDrawPile, makeCard} from './setup.js';

function pile() {
    return GameState.getState().drawPile;
}

function drawOrder(count) {
    // Mirrors the real draw mechanism: pop() from the array end.
    const order = [];
    for (let i = 0; i < count; i += 1) {
        order.push(pile().pop());
    }
    return order;
}

describe('Issue #150 — placeExplodingKitten() uses "cards from the top"', () => {
    beforeEach(() => {
        setupPlayers(2);
        setupDrawPile(['skip', 'attack', 'favor', 'nope', 'tacocat']);
    });

    it('position 0 puts the kitten on top: it is the next card drawn', () => {
        const ek = makeCard('exploding_kitten', 99);
        TurnEngine.placeExplodingKitten(ek, 0);

        expect(pile()).toHaveLength(6);
        expect(pile()[pile().length - 1].instanceId).toBe(ek.instanceId);

        const drawn = drawOrder(1)[0];
        expect(drawn.instanceId).toBe(ek.instanceId);
    });

    it('position = deckSize puts the kitten at the bottom: it is drawn last', () => {
        const deckSize = pile().length;
        const ek = makeCard('exploding_kitten', 99);
        TurnEngine.placeExplodingKitten(ek, deckSize);

        expect(pile()[0].instanceId).toBe(ek.instanceId);

        const drawn = drawOrder(deckSize + 1);
        expect(drawn[drawn.length - 1].instanceId).toBe(ek.instanceId);
    });

    it('clamps positions greater than deckSize to the bottom', () => {
        const deckSize = pile().length;
        const ek = makeCard('exploding_kitten', 99);
        TurnEngine.placeExplodingKitten(ek, deckSize + 50);

        expect(pile()[0].instanceId).toBe(ek.instanceId);
        expect(pile()).toHaveLength(deckSize + 1);
    });

    it('keeps the legacy no-position default at the bottom', () => {
        const ek = makeCard('exploding_kitten', 99);
        TurnEngine.placeExplodingKitten(ek);

        expect(pile()[0].instanceId).toBe(ek.instanceId);
    });

    it('draws exactly `position` cards before the kitten (for every position)', () => {
        const deckSize = pile().length;
        for (let position = 0; position <= deckSize; position += 1) {
            setupDrawPile(['skip', 'attack', 'favor', 'nope', 'tacocat']);
            const ek = makeCard('exploding_kitten', 100 + position);
            TurnEngine.placeExplodingKitten(ek, position);

            const drawn = drawOrder(deckSize + 1);
            const kittenIndex = drawn.findIndex((card) => card.instanceId === ek.instanceId);
            expect(kittenIndex, `position ${position} draw order`).toBe(position);
        }
    });

    it('stays consistent with TurnEngine.drawCard()/pop() for position 0', () => {
        const ek = makeCard('exploding_kitten', 99);
        TurnEngine.placeExplodingKitten(ek, 0);

        const result = TurnEngine.drawCard(0);
        expect(result.success).toBe(true);
        expect(result.card.instanceId).toBe(ek.instanceId);
    });
});

describe('Issue #150 — AI defuse placement keeps its aggressive intent', () => {
    beforeEach(() => {
        setupPlayers(2);
        setupDrawPile(['skip', 'attack', 'favor', 'nope']);
    });

    it('hard AI places near the top (low position)', () => {
        AI.setDifficulty('hard');
        for (let i = 0; i < 100; i += 1) {
            const position = AI.aiChooseDefusePosition(100);
            expect(position).toBeGreaterThanOrEqual(0);
            expect(position).toBeLessThanOrEqual(30);
        }
    });

    it('medium AI places closer to the top than the bottom', () => {
        AI.setDifficulty('medium');
        for (let i = 0; i < 100; i += 1) {
            const position = AI.aiChooseDefusePosition(100);
            expect(position).toBeGreaterThanOrEqual(0);
            expect(position).toBeLessThanOrEqual(45);
        }
    });

    it('easy AI still explores the full deck range', () => {
        AI.setDifficulty('easy');
        const seen = new Set();
        for (let i = 0; i < 500; i += 1) {
            const position = AI.aiChooseDefusePosition(10);
            expect(position).toBeGreaterThanOrEqual(0);
            expect(position).toBeLessThanOrEqual(10);
            seen.add(position);
        }
        // With 500 draws at 11 possible values, easy must hit both extremes.
        expect(seen.has(0)).toBe(true);
        expect(seen.has(10)).toBe(true);
    });

    it('returns 0 for an empty deck', () => {
        AI.setDifficulty('hard');
        expect(AI.aiChooseDefusePosition(0)).toBe(0);
    });
});
