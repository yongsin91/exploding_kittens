import {describe, it, expect, beforeAll} from 'vitest';
import './setup.js';
import {Deck} from './setup.js';

const {createDeck, shuffle, removeExplodingKittens, removeDefuses} = Deck;

describe('Module 02 — Deck & Shuffle Logic', () => {
    describe('createDeck()', () => {
        it('creates a deck with correct size for 2 players (1 EK)', () => {
            const deck = createDeck(2);
            expect(deck).toHaveLength(53); // 52 + 1 EK
        });

        it('creates a deck with correct size for 3 players (2 EKs)', () => {
            const deck = createDeck(3);
            expect(deck).toHaveLength(54); // 52 + 2 EKs
        });

        it('creates a deck with correct size for 5 players (4 EKs)', () => {
            const deck = createDeck(5);
            expect(deck).toHaveLength(56); // 52 + 4 EKs
        });

        it('contains exactly (playerCount - 1) Exploding Kittens', () => {
            for (let p = 2; p <= 5; p++) {
                const deck = createDeck(p);
                const eks = deck.filter((c) => c.type === 'exploding_kitten');
                expect(eks).toHaveLength(p - 1);
            }
        });

        it('contains exactly 6 Defuse cards regardless of player count', () => {
            for (let p = 2; p <= 5; p++) {
                const deck = createDeck(p);
                const defuses = deck.filter((c) => c.type === 'defuse');
                expect(defuses).toHaveLength(6);
            }
        });

        it('has correct composition for 2-player deck', () => {
            const deck = createDeck(2);
            const counts = {};
            deck.forEach((c) => {
                counts[c.type] = (counts[c.type] || 0) + 1;
            });
            expect(counts).toEqual({
                exploding_kitten: 1,
                defuse: 6,
                nope: 5,
                attack: 4,
                skip: 4,
                favor: 4,
                shuffle: 4,
                see_the_future: 5,
                tacocat: 4,
                cattermelon: 4,
                hairy_potato_cat: 4,
                beard_cat: 4,
                rainbow_cat: 4
            });
        });

        it('every card has a unique instanceId', () => {
            const deck = createDeck(4);
            const ids = deck.map((c) => c.instanceId);
            expect(new Set(ids).size).toBe(ids.length);
        });

        it('throws on non-integer playerCount', () => {
            expect(() => createDeck(2.5)).toThrow();
            expect(() => createDeck('two')).toThrow();
            expect(() => createDeck(null)).toThrow();
        });

        it('throws on playerCount below MIN_PLAYERS', () => {
            expect(() => createDeck(1)).toThrow();
            expect(() => createDeck(0)).toThrow();
        });

        it('throws on playerCount above MAX_PLAYERS', () => {
            expect(() => createDeck(6)).toThrow();
        });
    });

    describe('shuffle()', () => {
        it('preserves array length', () => {
            const arr = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
            const shuffled = shuffle(arr);
            expect(shuffled).toHaveLength(arr.length);
        });

        it('preserves all elements (same multiset)', () => {
            const arr = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
            const shuffled = shuffle(arr);
            expect(shuffled.sort((a, b) => a - b)).toEqual(arr);
        });

        it('does not mutate the original array', () => {
            const arr = [1, 2, 3, 4, 5];
            const original = [...arr];
            shuffle(arr);
            expect(arr).toEqual(original);
        });

        it('returns empty array for non-array input', () => {
            expect(shuffle(null)).toEqual([]);
            expect(shuffle(undefined)).toEqual([]);
            expect(shuffle('string')).toEqual([]);
            expect(shuffle(42)).toEqual([]);
        });

        it('returns same single-element array', () => {
            const arr = [42];
            const shuffled = shuffle(arr);
            expect(shuffled).toEqual([42]);
        });

        it('returns empty array unchanged', () => {
            const shuffled = shuffle([]);
            expect(shuffled).toEqual([]);
        });

        it('produces different orders across multiple shuffles (randomization)', () => {
            const arr = Array.from({length: 50}, (_, i) => i);
            const results = new Set();
            for (let i = 0; i < 20; i++) {
                results.add(shuffle(arr).join(','));
            }
            // With 50 elements, getting identical shuffles is astronomically unlikely
            expect(results.size).toBeGreaterThan(1);
        });
    });

    describe('removeExplodingKittens()', () => {
        it('extracts all EKs and leaves a clean deck', () => {
            const deck = createDeck(5); // 4 EKs
            const {cleanDeck, removedKittens} = removeExplodingKittens(deck);

            expect(removedKittens).toHaveLength(4);
            expect(cleanDeck).toHaveLength(deck.length - 4);
            // Clean deck should have zero EKs
            expect(cleanDeck.filter((c) => c.type === 'exploding_kitten')).toHaveLength(0);
        });

        it('all removed cards are exploding_kitten type', () => {
            const deck = createDeck(3); // 2 EKs
            const {removedKittens} = removeExplodingKittens(deck);
            expect(removedKittens.every((c) => c.type === 'exploding_kitten')).toBe(true);
        });

        it('preserves total card count (cleanDeck + removed = original)', () => {
            const deck = createDeck(4); // 3 EKs
            const {cleanDeck, removedKittens} = removeExplodingKittens(deck);
            expect(cleanDeck.length + removedKittens.length).toBe(deck.length);
        });

        it('returns empty removals when deck has no EKs', () => {
            const {cleanDeck, removedKittens} = removeExplodingKittens(
                Array.from({length: 10}, (_, i) => ({type: 'skip', instanceId: `skip-${i}`}))
            );
            expect(removedKittens).toHaveLength(0);
            expect(cleanDeck).toHaveLength(10);
        });
    });

    describe('removeDefuses()', () => {
        it('extracts all Defuses and leaves a clean deck', () => {
            const deck = createDeck(2); // 6 Defuses
            const {cleanDeck, removedDefuses} = removeDefuses(deck);

            expect(removedDefuses).toHaveLength(6);
            expect(cleanDeck.filter((c) => c.type === 'defuse')).toHaveLength(0);
        });

        it('all removed cards are defuse type', () => {
            const deck = createDeck(2);
            const {removedDefuses} = removeDefuses(deck);
            expect(removedDefuses.every((c) => c.type === 'defuse')).toBe(true);
        });

        it('preserves total card count', () => {
            const deck = createDeck(3);
            const {cleanDeck, removedDefuses} = removeDefuses(deck);
            expect(cleanDeck.length + removedDefuses.length).toBe(deck.length);
        });

        it('returns empty removals when deck has no Defuses', () => {
            const {cleanDeck, removedDefuses} = removeDefuses(
                Array.from({length: 5}, (_, i) => ({type: 'skip', instanceId: `skip-${i}`}))
            );
            expect(removedDefuses).toHaveLength(0);
            expect(cleanDeck).toHaveLength(5);
        });
    });

    describe('Deck API freeze', () => {
        it('Deck object is frozen (immutable API)', () => {
            expect(Object.isFrozen(window.Deck)).toBe(true);
        });
    });
});
