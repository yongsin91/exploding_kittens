/**
 * Unit Test Setup
 *
 * Loads the game's ES modules (01-09) into a Node.js environment by
 * importing them directly and populating global.window with their
 * exported APIs. This mirrors the window compatibility layer that
 * app.js sets up in the browser.
 *
 * After importing this file, all module APIs are available on global.window:
 *   window.Deck, window.Combo, window.TurnEngine, window.AI, etc.
 */

import {
    CARD_TYPES,
    DECK_COMPOSITION,
    COMBO_TYPES,
    GAME_CONFIG,
    debug
} from '../../js/modules/01-constants.js';
import {Deck} from '../../js/modules/02-deck.js';
import {GameState} from '../../js/modules/03-game-state.js';
import {Player} from '../../js/modules/04-player.js';
import {TurnEngine} from '../../js/modules/05-turn-engine.js';
import {CardEffects} from '../../js/modules/06-card-effects.js';
import {Combo} from '../../js/modules/07-combo.js';
import {Nope} from '../../js/modules/08-nope.js';
import {AI} from '../../js/modules/09-ai.js';

// --- Create a minimal browser-like global ---

global.window = {
    debug: debug
};

// --- Populate window with module exports ---

global.window.CARD_TYPES = CARD_TYPES;
global.window.DECK_COMPOSITION = DECK_COMPOSITION;
global.window.COMBO_TYPES = COMBO_TYPES;
global.window.GAME_CONFIG = GAME_CONFIG;
global.window.Deck = Deck;
// Spread Deck's frozen properties for tests that destructure individual functions
global.window.shuffle = Deck.shuffle;
global.window.createDeck = Deck.createDeck;
global.window.removeExplodingKittens = Deck.removeExplodingKittens;
global.window.removeDefuses = Deck.removeDefuses;
global.window.GameState = GameState;
global.window.Player = Player;
global.window.TurnEngine = TurnEngine;
global.window.CardEffects = CardEffects;
global.window.Combo = Combo;
global.window.Nope = Nope;
global.window.AI = AI;

// --- Re-export modules for direct ES import by unit tests ---
// Unit tests import their module APIs from here (e.g.
//   `import {AI, GameState} from './setup.js';`) instead of reading them off
// the `window` global. The `global.window` shim above remains ONLY because
// production modules 03/06 reference `window.GAME_CONFIG` / `window.Deck` at
// runtime for browser/E2E compatibility — tests no longer depend on it for
// API access. (Task 3: decouple window test globals from production.)
export {
    CARD_TYPES,
    DECK_COMPOSITION,
    COMBO_TYPES,
    GAME_CONFIG,
    Deck,
    GameState,
    Player,
    TurnEngine,
    CardEffects,
    Combo,
    Nope,
    AI
};

// --- Test helpers ---

/**
 * Create a card instance for testing.
 * @param {string} type - Card type (e.g. 'tacocat', 'attack')
 * @param {number} id - Instance number
 * @returns {Object} Card instance
 */
export function makeCard(type, id = 1) {
    const def = global.window.CARD_TYPES[type];
    if (!def) throw new Error(`Unknown card type: ${type}`);
    return {
        instanceId: `${type}-${id}`,
        type,
        cornerIcon: def.cornerIcon,
        emoji: def.emoji,
        name: def.name
    };
}

/**
 * Create N card instances of the same type.
 * @param {string} type - Card type
 * @param {number} count - How many to create
 * @returns {Array} Array of card instances
 */
export function makeCards(type, count) {
    const cards = [];
    for (let i = 0; i < count; i++) {
        cards.push(makeCard(type, i + 1));
    }
    return cards;
}

/**
 * Reset game state and create fresh players for a new test scenario.
 * @param {number} playerCount - Number of players to create
 * @returns {Array} The created player objects
 */
export function setupPlayers(playerCount = 2) {
    const {GameState, Player} = global.window;
    GameState.reset();

    const players = [];
    for (let i = 0; i < playerCount; i++) {
        const player = Player.createPlayer(i, `Player ${i + 1}`, i > 0);
        GameState.mutate((state) => {
            state.players.push(player);
        });
        players.push(player);
    }
    return players;
}

/**
 * Set up a draw pile with the given card types (top of deck = last element).
 * @param {Array} cardTypes - Array of card type strings (last = top of deck)
 * @returns {Array} The draw pile
 */
export function setupDrawPile(cardTypes) {
    const {GameState} = global.window;
    const cards = cardTypes.map((t, i) => makeCard(t, i + 1));
    GameState.mutate((state) => {
        state.drawPile = cards;
    });
    return cards;
}

/**
 * Add specific cards to a player's hand.
 * @param {number} playerId - Player ID
 * @param {Array} cardTypes - Array of card type strings
 * @returns {Array} The added cards
 */
export function giveHand(playerId, cardTypes) {
    const {Player} = global.window;
    const cards = cardTypes.map((t, i) => makeCard(t, i + 1));
    cards.forEach((card) => {
        Player.addCardToHand(playerId, card);
    });
    return cards;
}
