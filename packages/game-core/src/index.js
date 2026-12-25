// @ek/game-core — pure game logic, shared by browser UI and (future) server.
// No DOM, no window, no network. UI/server layers subscribe via CoreEvents.

export {CARD_TYPES, DECK_COMPOSITION, COMBO_TYPES, GAME_CONFIG, debug} from './constants.js';
export {Deck} from './deck.js';
export {GameState} from './state.js';
export {Player} from './player.js';
export {TurnEngine} from './turn-engine.js';
export {CardEffects} from './effects.js';
export {Combo} from './combo.js';
export {Nope} from './nope.js';
export {AI} from './ai.js';
export {CoreEvents} from './events.js';
