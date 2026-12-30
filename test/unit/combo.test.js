import {describe, it, expect} from 'vitest';
import './setup.js';
import {Combo, GameState, giveHand, makeCard, makeCards, setupPlayers} from './setup.js';

describe('Module 07 — Combo Detection', () => {
    describe('detectCombo()', () => {
        it('returns null for empty array', () => {
            expect(Combo.detectCombo([])).toBeNull();
        });

        it('returns null for non-array input', () => {
            expect(Combo.detectCombo(null)).toBeNull();
            expect(Combo.detectCombo(undefined)).toBeNull();
            expect(Combo.detectCombo('string')).toBeNull();
        });

        it('returns null for a single card', () => {
            expect(Combo.detectCombo([makeCard('tacocat')])).toBeNull();
        });

        it('returns null for two different cat cards (no pair)', () => {
            const cards = [makeCard('tacocat'), makeCard('cattermelon')];
            const combo = Combo.detectCombo(cards);
            expect(combo).toBeNull();
        });

        it('returns null for non-cat cards (attack, skip, etc.)', () => {
            const cards = [makeCard('attack', 1), makeCard('attack', 2)];
            const combo = Combo.detectCombo(cards);
            expect(combo).toBeNull();
        });
    });

    describe('Two of a Kind', () => {
        it('detects two identical cat cards', () => {
            const cards = makeCards('tacocat', 2);
            const combo = Combo.detectCombo(cards);
            expect(combo).not.toBeNull();
            expect(combo.type).toBe('two_of_a_kind');
            expect(combo.comboType).toBe('two_of_a_kind');
            expect(combo.cards).toHaveLength(2);
        });

        it('detects two of the same cat type with correct icon', () => {
            const cards = makeCards('cattermelon', 2);
            const combo = Combo.detectCombo(cards);
            expect(combo).not.toBeNull();
            expect(combo.type).toBe('two_of_a_kind');
            expect(combo.icon).toBe('melon');
        });

        it('detects a pair among 3+ cards of the same type', () => {
            const cards = makeCards('beard_cat', 3);
            const combo = Combo.detectCombo(cards);
            // 3 of a kind should be detected as three_of_a_kind (higher priority)
            expect(combo.type).toBe('three_of_a_kind');
        });

        it('detects a pair when mixed with other card types', () => {
            const cards = [makeCard('tacocat', 1), makeCard('skip', 1), makeCard('tacocat', 2)];
            const combo = Combo.detectCombo(cards);
            expect(combo).not.toBeNull();
            expect(combo.type).toBe('two_of_a_kind');
            expect(combo.icon).toBe('taco');
        });

        it('has steal_random action', () => {
            const cards = makeCards('hairy_potato_cat', 2);
            const combo = Combo.detectCombo(cards);
            expect(combo.action).toBe('steal_random');
        });

        it('detects pair for each cat type', () => {
            const catTypes = [
                'tacocat',
                'cattermelon',
                'hairy_potato_cat',
                'beard_cat',
                'rainbow_cat'
            ];
            for (const type of catTypes) {
                const combo = Combo.detectCombo(makeCards(type, 2));
                expect(combo).not.toBeNull();
                expect(combo.type).toBe('two_of_a_kind');
            }
        });
    });

    describe('Three of a Kind', () => {
        it('detects three identical cat cards', () => {
            const cards = makeCards('tacocat', 3);
            const combo = Combo.detectCombo(cards);
            expect(combo).not.toBeNull();
            expect(combo.type).toBe('three_of_a_kind');
            expect(combo.cards).toHaveLength(3);
        });

        it('detects three of the same cat type with correct icon', () => {
            const cards = makeCards('cattermelon', 3);
            const combo = Combo.detectCombo(cards);
            expect(combo.icon).toBe('melon');
        });

        it('has steal_named action', () => {
            const cards = makeCards('beard_cat', 3);
            const combo = Combo.detectCombo(cards);
            expect(combo.action).toBe('steal_named');
        });

        it('detects three of a kind among mixed cards', () => {
            const cards = [
                makeCard('skip', 1),
                makeCard('tacocat', 1),
                makeCard('tacocat', 2),
                makeCard('tacocat', 3),
                makeCard('attack', 1)
            ];
            const combo = Combo.detectCombo(cards);
            expect(combo.type).toBe('three_of_a_kind');
            expect(combo.icon).toBe('taco');
        });

        it('takes priority over two of a kind when 3+ cards exist', () => {
            const cards = makeCards('rainbow_cat', 4);
            const combo = Combo.detectCombo(cards);
            expect(combo.type).toBe('three_of_a_kind');
        });
    });

    describe('Five Different', () => {
        it('detects five cat cards with all different icons', () => {
            const cards = [
                makeCard('tacocat'),
                makeCard('cattermelon'),
                makeCard('hairy_potato_cat'),
                makeCard('beard_cat'),
                makeCard('rainbow_cat')
            ];
            const combo = Combo.detectCombo(cards);
            expect(combo).not.toBeNull();
            expect(combo.type).toBe('five_different');
            expect(combo.cards).toHaveLength(5);
        });

        it('has pick_from_discard action', () => {
            const cards = [
                makeCard('tacocat'),
                makeCard('cattermelon'),
                makeCard('hairy_potato_cat'),
                makeCard('beard_cat'),
                makeCard('rainbow_cat')
            ];
            const combo = Combo.detectCombo(cards);
            expect(combo.action).toBe('pick_from_discard');
        });

        it('has five unique icons', () => {
            const cards = [
                makeCard('tacocat'),
                makeCard('cattermelon'),
                makeCard('hairy_potato_cat'),
                makeCard('beard_cat'),
                makeCard('rainbow_cat')
            ];
            const combo = Combo.detectCombo(cards);
            expect(combo.icons).toHaveLength(5);
            expect(new Set(combo.icons).size).toBe(5);
        });

        it('takes priority over three of a kind', () => {
            const cards = [
                makeCard('tacocat', 1),
                makeCard('tacocat', 2),
                makeCard('tacocat', 3),
                makeCard('cattermelon'),
                makeCard('hairy_potato_cat'),
                makeCard('beard_cat'),
                makeCard('rainbow_cat')
            ];
            const combo = Combo.detectCombo(cards);
            // Five different is checked first
            expect(combo.type).toBe('five_different');
        });

        it('returns null for only 4 different cat cards', () => {
            const cards = [
                makeCard('tacocat'),
                makeCard('cattermelon'),
                makeCard('hairy_potato_cat'),
                makeCard('beard_cat')
            ];
            const combo = Combo.detectCombo(cards);
            expect(combo).toBeNull();
        });
    });

    describe('canComboBeNoped()', () => {
        it('returns true for two_of_a_kind', () => {
            const combo = Combo.detectCombo(makeCards('tacocat', 2));
            expect(Combo.canComboBeNoped(combo)).toBe(true);
        });

        it('returns true for three_of_a_kind', () => {
            const combo = Combo.detectCombo(makeCards('tacocat', 3));
            expect(Combo.canComboBeNoped(combo)).toBe(true);
        });

        it('returns true for five_different', () => {
            const combo = Combo.detectCombo([
                makeCard('tacocat'),
                makeCard('cattermelon'),
                makeCard('hairy_potato_cat'),
                makeCard('beard_cat'),
                makeCard('rainbow_cat')
            ]);
            expect(Combo.canComboBeNoped(combo)).toBe(true);
        });

        it('returns false for null input', () => {
            expect(Combo.canComboBeNoped(null)).toBe(false);
        });
    });

    describe('resolveThreeOfAKind() logging (#194)', () => {
        it('logs card names and combo wording when the named card is stolen', () => {
            setupPlayers(2);
            const cards = giveHand(0, ['tacocat', 'tacocat', 'tacocat']);
            giveHand(1, ['tacocat']);

            const combo = Combo.detectCombo(cards);
            const result = Combo.resolveCombo(combo, 0, 1, 'tacocat');

            const entry = GameState.getState().actionLog.find(
                (logEntry) => logEntry.type === 'COMBO_RESOLVED'
            );
            expect(entry.description).toBe(
                'Player 1 played Three of a Kind (Tacocat) and stole the Tacocat from Player 2!'
            );
            expect(result.description).toBe('Player 1 stole the Tacocat from Player 2!');
            expect(entry.description).not.toContain('🌮');
        });

        it('still logs the combo when the target lacks the named card', () => {
            setupPlayers(2);
            const cards = giveHand(0, ['tacocat', 'tacocat', 'tacocat']);
            giveHand(1, ['skip']);

            const combo = Combo.detectCombo(cards);
            const result = Combo.resolveCombo(combo, 0, 1, 'exploding_kitten');

            const entry = GameState.getState().actionLog.find(
                (logEntry) => logEntry.type === 'COMBO_RESOLVED'
            );
            expect(entry.description).toBe(
                'Player 1 played Three of a Kind (Tacocat) but Player 2 had no Exploding Kitten!'
            );
            expect(result.stolenCard).toBeNull();
            expect(entry.description).not.toMatch(/[\u{1F000}-\u{1FAFF}]/u);
        });
    });

    describe('steal animation state (#280)', () => {
        it('records the stolen card and source player for Two of a Kind', () => {
            setupPlayers(2);
            const cards = giveHand(0, ['tacocat', 'tacocat']);
            giveHand(1, ['skip']);

            const combo = Combo.detectCombo(cards);
            const result = Combo.resolveCombo(combo, 0, 1, null);
            const state = GameState.getState();

            expect(state.lastStolenCardId).toBe(result.stolenCard.instanceId);
            expect(state.lastStolenFromPlayerId).toBe(1);
            expect(state.lastStolenFromDiscard).toBe(false);
        });

        it('records the named card for Three of a Kind', () => {
            setupPlayers(2);
            const cards = giveHand(0, ['tacocat', 'tacocat', 'tacocat']);
            giveHand(1, ['defuse']);

            const combo = Combo.detectCombo(cards);
            const result = Combo.resolveCombo(combo, 0, 1, 'defuse');
            const state = GameState.getState();

            expect(state.lastStolenCardId).toBe(result.stolenCard.instanceId);
            expect(state.lastStolenFromPlayerId).toBe(1);
            expect(state.lastStolenFromDiscard).toBe(false);
        });

        it('leaves the steal state untouched when the named card is absent', () => {
            setupPlayers(2);
            const cards = giveHand(0, ['tacocat', 'tacocat', 'tacocat']);
            giveHand(1, ['skip']);

            const combo = Combo.detectCombo(cards);
            Combo.resolveCombo(combo, 0, 1, 'exploding_kitten');
            const state = GameState.getState();

            expect(state.lastStolenCardId).toBeNull();
            expect(state.lastStolenFromPlayerId).toBeNull();
        });

        it('leaves the steal state untouched when the target hand is empty', () => {
            setupPlayers(2);
            const cards = giveHand(0, ['tacocat', 'tacocat']);

            const combo = Combo.detectCombo(cards);
            Combo.resolveCombo(combo, 0, 1, null);
            const state = GameState.getState();

            expect(state.lastStolenCardId).toBeNull();
            expect(state.lastStolenFromPlayerId).toBeNull();
        });

        it('records a discard-pile pick for Five Different', () => {
            setupPlayers(2);
            giveHand(0, ['tacocat', 'cattermelon', 'hairy_potato_cat', 'beard_cat', 'rainbow_cat']);
            const discardCard = makeCard('skip', 99);
            GameState.mutate((state) => {
                state.discardPile.push(discardCard);
            });

            Combo.pickFromDiscard(0, discardCard.instanceId);
            const state = GameState.getState();

            expect(state.lastStolenCardId).toBe(discardCard.instanceId);
            expect(state.lastStolenFromPlayerId).toBeNull();
            expect(state.lastStolenFromDiscard).toBe(true);
        });
    });

    describe('eligibility on a full hand (#281)', () => {
        it('detects a pair among non-cat cards', () => {
            const hand = [
                makeCard('skip', 1),
                makeCard('tacocat', 1),
                makeCard('attack', 1),
                makeCard('tacocat', 2)
            ];
            expect(Combo.detectCombo(hand).type).toBe('two_of_a_kind');
        });

        it('prefers three of a kind over a separate pair', () => {
            const hand = [
                makeCard('tacocat', 1),
                makeCard('tacocat', 2),
                makeCard('tacocat', 3),
                makeCard('cattermelon', 1),
                makeCard('cattermelon', 2)
            ];
            expect(Combo.detectCombo(hand).type).toBe('three_of_a_kind');
        });

        it('prefers five different over three of a kind', () => {
            const hand = [
                makeCard('tacocat', 1),
                makeCard('tacocat', 2),
                makeCard('tacocat', 3),
                makeCard('cattermelon', 1),
                makeCard('hairy_potato_cat', 1),
                makeCard('beard_cat', 1),
                makeCard('rainbow_cat', 1)
            ];
            expect(Combo.detectCombo(hand).type).toBe('five_different');
        });

        it('returns null when no combo tier is possible', () => {
            const hand = [
                makeCard('skip', 1),
                makeCard('attack', 1),
                makeCard('favor', 1),
                makeCard('tacocat', 1),
                makeCard('cattermelon', 1)
            ];
            expect(Combo.detectCombo(hand)).toBeNull();
        });
    });

    describe('getComboDescription()', () => {
        it('returns description for two_of_a_kind', () => {
            const combo = Combo.detectCombo(makeCards('tacocat', 2));
            const desc = Combo.getComboDescription(combo);
            expect(desc).toContain('Two');
            expect(desc).toContain('taco');
        });

        it('returns description for three_of_a_kind', () => {
            const combo = Combo.detectCombo(makeCards('tacocat', 3));
            const desc = Combo.getComboDescription(combo);
            expect(desc).toContain('Three');
        });

        it('returns description for five_different', () => {
            const combo = Combo.detectCombo([
                makeCard('tacocat'),
                makeCard('cattermelon'),
                makeCard('hairy_potato_cat'),
                makeCard('beard_cat'),
                makeCard('rainbow_cat')
            ]);
            const desc = Combo.getComboDescription(combo);
            expect(desc).toContain('Five Different');
        });

        it('returns "Unknown combo" for null', () => {
            expect(Combo.getComboDescription(null)).toBe('Unknown combo');
        });
    });
});

describe('Module 07 — Combo enumeration', () => {
    describe('detectAllCombos()', () => {
        it('returns an empty list for empty, non-array or combo-less input', () => {
            expect(Combo.detectAllCombos([])).toEqual([]);
            expect(Combo.detectAllCombos(null)).toEqual([]);
            expect(Combo.detectAllCombos(undefined)).toEqual([]);
            expect(
                Combo.detectAllCombos([
                    makeCard('skip', 1),
                    makeCard('tacocat', 1),
                    makeCard('cattermelon', 1)
                ])
            ).toEqual([]);
        });

        it('lists one two-of-a-kind entry for a single pair', () => {
            const combos = Combo.detectAllCombos(makeCards('tacocat', 2));

            expect(combos).toHaveLength(1);
            expect(combos[0].type).toBe('two_of_a_kind');
            expect(combos[0].icon).toBe('taco');
            expect(combos[0].cards.map((c) => c.instanceId)).toEqual(['tacocat-1', 'tacocat-2']);
        });

        it('lists both a pair and a triple for three of the same icon', () => {
            const combos = Combo.detectAllCombos(makeCards('beard_cat', 3));

            expect(combos.map((c) => c.type)).toEqual(['two_of_a_kind', 'three_of_a_kind']);
            expect(combos[0].cards).toHaveLength(2);
            expect(combos[1].cards).toHaveLength(3);
            expect(combos[0].icon).toBe('beard');
            expect(combos[1].icon).toBe('beard');
        });

        it('lists every combo a hand can form without collapsing', () => {
            const hand = [
                makeCard('tacocat', 1),
                makeCard('tacocat', 2),
                makeCard('cattermelon', 1),
                makeCard('cattermelon', 2),
                makeCard('hairy_potato_cat', 1),
                makeCard('beard_cat', 1),
                makeCard('rainbow_cat', 1)
            ];

            const combos = Combo.detectAllCombos(hand);

            expect(combos.map((c) => c.type)).toEqual([
                'two_of_a_kind',
                'two_of_a_kind',
                'five_different'
            ]);
            expect(combos[0].icon).toBe('taco');
            expect(combos[1].icon).toBe('melon');
            expect(combos[2].cards).toHaveLength(5);
        });

        it('uses the first five distinct icons by hand order for five different', () => {
            const hand = [
                makeCard('tacocat', 1),
                makeCard('tacocat', 2),
                makeCard('cattermelon', 1),
                makeCard('hairy_potato_cat', 1),
                makeCard('beard_cat', 1),
                makeCard('rainbow_cat', 1)
            ];

            const combos = Combo.detectAllCombos(hand);
            const five = combos.find((c) => c.type === 'five_different');

            expect(five.cards.map((c) => c.instanceId)).toEqual([
                'tacocat-1',
                'cattermelon-1',
                'hairy_potato_cat-1',
                'beard_cat-1',
                'rainbow_cat-1'
            ]);
        });
    });
});
