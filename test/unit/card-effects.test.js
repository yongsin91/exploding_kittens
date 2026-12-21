import {describe, it, expect, beforeEach} from 'vitest';
import './setup.js';
import {CardEffects, GameState, TurnEngine, setupPlayers, setupDrawPile} from './setup.js';

describe('Module 06 — Card Effects', () => {
    beforeEach(() => {
        setupPlayers(2);
    });

    describe('handleSeeTheFuture()', () => {
        it('returns the peeked cards in the order they will be drawn', () => {
            // Top of deck = last element = 'favor'
            setupDrawPile(['cattermelon', 'skip', 'attack', 'favor']);

            const result = CardEffects.resolveCardEffect('see_the_future', 0);

            expect(result.success).toBe(true);
            expect(result.peekedCards.map((c) => c.type)).toEqual(['favor', 'attack', 'skip']);

            const drawn = [
                TurnEngine.drawCard(0).card.type,
                TurnEngine.drawCard(0).card.type,
                TurnEngine.drawCard(0).card.type
            ];
            expect(drawn).toEqual(['favor', 'attack', 'skip']);
        });

        it('does not open the peek modal — the nope resolver does that', () => {
            setupDrawPile(['cattermelon', 'skip', 'attack', 'favor']);

            const result = CardEffects.resolveCardEffect('see_the_future', 0);

            expect(result.requiresNopeResolution).toBe(true);
            expect(result.requiresUI).toBe(true);
            expect(result.peekedCards).toHaveLength(3);
            expect(GameState.getState().activeModal).not.toBe('peek-modal');
        });
    });

    describe('handleShuffle()', () => {
        it('does not shuffle yet — executeShuffle() runs after nope resolution', () => {
            setupDrawPile(['skip', 'attack', 'favor', 'shuffle', 'tacocat']);
            const originalDeck = global.window.Deck;
            const shuffleCalls = [];
            global.window.Deck = Object.assign({}, originalDeck, {
                shuffle: function (pile) {
                    shuffleCalls.push(pile.length);
                    return pile.slice().reverse();
                }
            });

            try {
                const before = GameState.getState().drawPile.map((c) => c.instanceId);
                const result = CardEffects.resolveCardEffect('shuffle', 0);

                expect(result.success).toBe(true);
                expect(result.requiresNopeResolution).toBe(true);
                expect(shuffleCalls).toHaveLength(0);
                expect(GameState.getState().drawPile.map((c) => c.instanceId)).toEqual(before);
            } finally {
                global.window.Deck = originalDeck;
            }
        });
    });
});
