/**
 * Unit Test Setup
 *
 * Loads the game's IIFE modules (01-09) into a Node.js environment by
 * simulating the browser `window` global. Modules are read from disk
 * and eval'd in dependency order, exactly as they load in index.html.
 *
 * After requiring this file, all module APIs are available on global.window:
 *   window.Deck, window.Combo, window.TurnEngine, window.AI, etc.
 */

import {readFileSync} from 'fs';
import {join, dirname} from 'path';
import {fileURLToPath} from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MODULES_DIR = join(__dirname, '..', '..', 'js', 'modules');

// --- Create a minimal browser-like global ---

global.window = {
    debug: function () {}
};

// --- Load modules in strict dependency order (01-09) ---

const MODULE_ORDER = [
    '01-constants.js',
    '02-deck.js',
    '03-game-state.js',
    '04-player.js',
    '05-turn-engine.js',
    '06-card-effects.js',
    '07-combo.js',
    '08-nope.js',
    '09-ai.js'
];

for (const filename of MODULE_ORDER) {
    const code = readFileSync(join(MODULES_DIR, filename), 'utf-8');
    // eslint-disable-next-line no-eval
    eval(code);
}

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
