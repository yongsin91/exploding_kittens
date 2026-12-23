import {describe, it, expect, beforeEach} from 'vitest';
import './setup.js';
import {
    CARD_TYPES,
    TurnEngine,
    GameState,
    Player,
    setupPlayers,
    setupDrawPile,
    giveHand,
    makeCard
} from './setup.js';

describe('Module 05 — Turn Engine', () => {
    beforeEach(() => {
        setupPlayers(2);
    });

    describe('startTurn()', () => {
        it('returns true for valid alive player', () => {
            expect(TurnEngine.startTurn(0)).toBe(true);
        });

        it('returns false for invalid player ID', () => {
            expect(TurnEngine.startTurn(999)).toBe(false);
        });

        it('returns false for non-integer player ID', () => {
            expect(TurnEngine.startTurn(1.5)).toBe(false);
        });

        it('sets the current player index', () => {
            TurnEngine.startTurn(1);
            expect(GameState.getState().currentPlayerIndex).toBe(1);
        });

        it('resets cardsPlayed to empty array', () => {
            // Put some cards in cardsPlayed first
            GameState.setState({cardsPlayed: [{type: 'skip'}]});
            TurnEngine.startTurn(0);
            expect(GameState.getState().cardsPlayed).toEqual([]);
        });

        it('sets turn phase to "action"', () => {
            TurnEngine.startTurn(0);
            expect(GameState.getState().turnPhase).toBe('action');
        });
    });

    describe('Attack stacking math', () => {
        it('sets pendingAttackForNext to 2 when activateAttack() is called', () => {
            TurnEngine.activateAttack(2);
            expect(GameState.getState().pendingAttackForNext).toBe(2);
        });

        it('applies pending attack on next turn start (1 attack = 2 turns)', () => {
            // Player 0 plays attack: sets pendingAttackForNext = 2
            TurnEngine.activateAttack(2);
            expect(GameState.getState().pendingAttackForNext).toBe(2);

            // Player 1's turn starts — pending attack is applied
            TurnEngine.startTurn(1);
            expect(GameState.getState().attackTurnsRemaining).toBe(2);
            expect(GameState.getState().pendingAttackForNext).toBe(0);
        });

        it('attack stacking: 2 chained attacks compound to 4 turns', () => {
            // Player 0 attacks: pending = 2
            TurnEngine.activateAttack(2);
            expect(GameState.getState().pendingAttackForNext).toBe(2);

            // Player 1's turn starts — gets 2 attack turns
            TurnEngine.startTurn(1);
            expect(GameState.getState().attackTurnsRemaining).toBe(2);

            // Player 1 also plays attack instead of drawing
            // Per rules: remaining turns (2) + new attack (2) = 4
            const remaining = GameState.getState().attackTurnsRemaining;
            const newPending = remaining + 2; // 2 + 2 = 4
            TurnEngine.activateAttack(newPending);
            expect(GameState.getState().pendingAttackForNext).toBe(4);

            // Player 1's attack turn ends — deactivateAttack clears
            // attackTurnsRemaining but preserves pendingAttackForNext (#81 fix)
            TurnEngine.deactivateAttack();

            // Player 0's turn starts — gets 4 attack turns
            TurnEngine.startTurn(0);
            expect(GameState.getState().attackTurnsRemaining).toBe(4);
        });

        it('single attack gives target 2 turns', () => {
            TurnEngine.activateAttack(2);
            TurnEngine.startTurn(1);
            expect(GameState.getState().attackTurnsRemaining).toBe(2);
        });

        it('deactivateAttack() resets attackTurnsRemaining but preserves pendingAttackForNext', () => {
            TurnEngine.activateAttack(2);
            TurnEngine.startTurn(1);
            expect(GameState.getState().attackTurnsRemaining).toBe(2);

            TurnEngine.deactivateAttack();
            expect(GameState.getState().attackTurnsRemaining).toBe(0);
            // pendingAttackForNext was already 0 (consumed by startTurn), so this passes
            expect(GameState.getState().pendingAttackForNext).toBe(0);

            // Verify deactivateAttack does NOT clear a pending attack
            TurnEngine.activateAttack(5);
            TurnEngine.deactivateAttack();
            expect(GameState.getState().attackTurnsRemaining).toBe(0);
            expect(GameState.getState().pendingAttackForNext).toBe(5);
        });

        it('isUnderAttack() returns true when attackTurnsRemaining > 0', () => {
            TurnEngine.activateAttack(2);
            TurnEngine.startTurn(1);
            expect(TurnEngine.isUnderAttack()).toBe(true);
        });

        it('isUnderAttack() returns false when no attack active', () => {
            TurnEngine.startTurn(0);
            expect(TurnEngine.isUnderAttack()).toBe(false);
        });

        it('pendingAttackForNext is cleared after being applied', () => {
            TurnEngine.activateAttack(2);
            TurnEngine.startTurn(1);
            expect(GameState.getState().pendingAttackForNext).toBe(0);
        });

        it('no pending attack means attackTurnsRemaining stays 0', () => {
            TurnEngine.startTurn(0);
            expect(GameState.getState().attackTurnsRemaining).toBe(0);
        });

        it('triple chain: attack(2) -> attack(4) -> attack(6)', () => {
            // P0 attacks with 2
            TurnEngine.activateAttack(2);
            TurnEngine.startTurn(1);
            expect(GameState.getState().attackTurnsRemaining).toBe(2);

            // P1 attacks: 2 + 2 = 4
            TurnEngine.activateAttack(2 + 2);
            TurnEngine.deactivateAttack();
            TurnEngine.startTurn(0);
            expect(GameState.getState().attackTurnsRemaining).toBe(4);

            // P0 attacks: 4 + 2 = 6
            TurnEngine.activateAttack(4 + 2);
            TurnEngine.deactivateAttack();
            TurnEngine.startTurn(1);
            expect(GameState.getState().attackTurnsRemaining).toBe(6);
        });
    });

    describe('drawCard()', () => {
        it('draws the top card from the draw pile', () => {
            setupDrawPile(['skip', 'attack']);
            // Top of deck = last element = 'attack'
            const result = TurnEngine.drawCard(0);
            expect(result.success).toBe(true);
            expect(result.card.type).toBe('attack');
        });

        it('adds non-EK card to player hand', () => {
            setupDrawPile(['skip']);
            const handBefore = Player.getHandSize(0);
            TurnEngine.drawCard(0);
            expect(Player.getHandSize(0)).toBe(handBefore + 1);
        });

        it('handles Exploding Kitten draw with Defuse (enters defuse-placement phase)', () => {
            giveHand(0, ['defuse']);
            setupDrawPile(['exploding_kitten']);
            const result = TurnEngine.drawCard(0);
            expect(result.success).toBe(true);
            expect(result.card.type).toBe('exploding_kitten');
            expect(GameState.getState().turnPhase).toBe('defuse-placement');
            expect(GameState.getState().activeModal).toBe('defuse-modal');
        });

        it('handles Exploding Kitten draw without Defuse (player eliminated)', () => {
            setupDrawPile(['exploding_kitten']);
            TurnEngine.drawCard(0);
            expect(Player.getPlayerById(0).isAlive).toBe(false);
        });

        it('returns failure for empty draw pile', () => {
            setupDrawPile([]);
            const result = TurnEngine.drawCard(0);
            expect(result.success).toBe(false);
            expect(result.card).toBeNull();
        });

        it('returns failure for invalid player ID', () => {
            const result = TurnEngine.drawCard(999);
            expect(result.success).toBe(false);
        });

        it('decrements draw pile size by 1', () => {
            setupDrawPile(['skip', 'attack', 'favor']);
            const before = GameState.getState().drawPile.length;
            TurnEngine.drawCard(0);
            expect(GameState.getState().drawPile.length).toBe(before - 1);
        });

        it('logs a non-EK draw without revealing which card it was', () => {
            setupDrawPile(['tacocat']);
            TurnEngine.drawCard(0);
            const entry = GameState.getState().actionLog[0];
            expect(entry.type).toBe('CARD_DRAWN');
            expect(entry.description).toBe('Player 1 drew a card');
            expect(entry.cardType).toBeUndefined();
            expect(entry.cardEmoji).toBeUndefined();
        });

        it('logs an EK draw with the card details', () => {
            giveHand(0, ['defuse']);
            setupDrawPile(['exploding_kitten']);
            TurnEngine.drawCard(0);
            const entry = GameState.getState().actionLog[0];
            expect(entry.type).toBe('CARD_DRAWN');
            expect(entry.description).toBe('Player 1 drew an Exploding Kitten!');
            expect(entry.cardType).toBe('exploding_kitten');
            expect(entry.cardEmoji).toBe(CARD_TYPES.exploding_kitten.emoji);
        });
    });

    describe('placeExplodingKitten()', () => {
        it('places EK at the specified position counted from the top', () => {
            setupDrawPile(['skip', 'attack', 'favor']);
            const ek = makeCard('exploding_kitten');
            // position 1 = one card below the top (array end is the top).
            TurnEngine.placeExplodingKitten(ek, 1);
            const pile = GameState.getState().drawPile;
            expect(pile[pile.length - 2].type).toBe('exploding_kitten');
        });

        it('places EK at bottom when position is -1 (default)', () => {
            setupDrawPile(['skip', 'attack']);
            const ek = makeCard('exploding_kitten');
            TurnEngine.placeExplodingKitten(ek);
            const pile = GameState.getState().drawPile;
            // Bottom of the deck is the array start (cards are drawn via pop()).
            expect(pile[0].type).toBe('exploding_kitten');
        });

        it('increases draw pile size by 1', () => {
            setupDrawPile(['skip', 'attack']);
            const before = GameState.getState().drawPile.length;
            TurnEngine.placeExplodingKitten(makeCard('exploding_kitten'), 0);
            expect(GameState.getState().drawPile.length).toBe(before + 1);
        });
    });

    describe('getTurnPhase() / setTurnPhase()', () => {
        it('returns "action" by default after startTurn', () => {
            TurnEngine.startTurn(0);
            expect(TurnEngine.getTurnPhase()).toBe('action');
        });

        it('setTurnPhase updates the phase', () => {
            TurnEngine.setTurnPhase('nope-window');
            expect(TurnEngine.getTurnPhase()).toBe('nope-window');
        });

        it('setTurnPhase rejects invalid phase', () => {
            expect(TurnEngine.setTurnPhase('invalid-phase')).toBe(false);
        });
    });

    describe('getTurnSummary()', () => {
        it('returns a summary object with expected fields', () => {
            setupDrawPile(['skip', 'attack']);
            TurnEngine.startTurn(0);
            const summary = TurnEngine.getTurnSummary();
            expect(summary).toHaveProperty('currentPlayer');
            expect(summary).toHaveProperty('phase');
            expect(summary).toHaveProperty('attackTurnsRemaining');
            expect(summary).toHaveProperty('deckSize');
            expect(summary.deckSize).toBe(2);
        });
    });
});
