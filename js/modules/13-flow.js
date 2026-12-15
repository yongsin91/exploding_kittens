/**
 * Module 13: Game Flow Controller
 *
 * Orchestrates complete game lifecycle:
 * - Game initialization and setup (deck creation, card dealing)
 * - Turn sequence management
 * - Win condition checking
 * - Game over state handling
 * - Restart/reset flow
 * - Mode-specific dispatch (AI vs hot-seat)
 * - Player death handling
 *
 * AI turn execution is handled by Module 14 (AIController).
 *
 * @module GameFlow
 * @requires All modules (1-12, 14)
 * @exports {Object} GameFlow
 */

import {GAME_CONFIG, debug} from './01-constants.js';
import {Deck} from './02-deck.js';
import {GameState} from './03-game-state.js';
import {Player} from './04-player.js';
import {TurnEngine} from './05-turn-engine.js';
import {CardEffects} from './06-card-effects.js';
import {Combo} from './07-combo.js';
import {Nope} from './08-nope.js';
import {AI} from './09-ai.js';
import {UIRenderer} from './10-ui-renderer.js';
import {HotSeat} from './11-hotseat.js';
import {Events} from './12-events.js';
import {AIController} from './14-ai-controller.js';

debug('[Module 13: Game Flow Controller] Loading...');

// ========== STATE ==========

let gameConfig = null;
let isInitialized = false;

// ========== GAME INITIALIZATION ==========

/**
 * Initialize and start a new game.
 * @param {Object} config - Game configuration
 * @param {number} config.playerCount - Number of players (2-5)
 * @param {string} config.gameMode - 'ai' or 'hotseat'
 * @param {string} config.aiDifficulty - 'easy', 'medium', 'hard'
 * @param {string[]} config.playerNames - Array of player names
 */
function initGame(config) {
    debug('[GameFlow] Initializing game with config:', JSON.stringify(config));

    gameConfig = config;

    // 1. Reset game state
    GameState.reset();

    // 2. Set AI difficulty if in AI mode
    if (config.gameMode === 'ai' && AI) {
        AI.setDifficulty(config.aiDifficulty || 'medium');
    }

    // 3. Set hot-seat mode
    if (HotSeat) {
        HotSeat.setHotSeatMode(config.gameMode === 'hotseat');
    }

    // 4. Create players
    const players = [];
    for (let i = 0; i < config.playerCount; i++) {
        const isAI = config.gameMode === 'ai' && i > 0;
        const name = config.playerNames[i] || (isAI ? 'AI-' + i : 'Player ' + (i + 1));
        players.push(Player.createPlayer(i, name, isAI));
    }

    // 5. Create deck
    let deck = Deck.createDeck(config.playerCount);

    // 6. Remove Exploding Kittens and Defuses for initial dealing
    const ekResult = Deck.removeExplodingKittens(deck);
    deck = ekResult.cleanDeck;
    const defuseResult = Deck.removeDefuses(deck);
    deck = defuseResult.cleanDeck;

    // 7. Shuffle clean deck
    deck = Deck.shuffle(deck);

    // 8. Set initial game state with players (so Player module can find them)
    // In AI mode, always make the human player (index 0) go first for deterministic UX
    // In hot-seat mode, randomize the first player
    const firstPlayerIndex =
        config.gameMode === 'ai' ? 0 : Math.floor(Math.random() * players.length);
    GameState.setState({
        players: players,
        currentPlayerIndex: firstPlayerIndex,
        drawPile: [],
        discardPile: [],
        gamePhase: 'active',
        turnPhase: 'action',
        cardsPlayed: [],
        attackTurnsRemaining: 0,
        pendingAttackForNext: 0,
        nopeWindowActive: false,
        nopeWindowCard: null,
        nopeWindowExpires: null,
        activeModal: null,
        modalData: {},
        actionLog: [],
        lastAction: null
    });

    // 9. Deal (STARTING_HAND_SIZE - 1) cards + 1 Defuse to each player
    for (let p = 0; p < players.length; p++) {
        for (let c = 0; c < GAME_CONFIG.STARTING_HAND_SIZE - 1; c++) {
            if (deck.length > 0) {
                Player.addCardToHand(p, deck.pop());
            }
        }
        // Give each player a Defuse from the removed defuses
        if (defuseResult.removedDefuses.length > 0) {
            Player.addCardToHand(p, defuseResult.removedDefuses.pop());
        }
    }

    // 10. Insert all Exploding Kittens back (count already set by createDeck)
    deck = deck.concat(ekResult.removedKittens);

    // 11. Insert remaining Defuses (from removed pool)
    const remainingDefuses = defuseResult.removedDefuses;
    const maxExtraDefuses = config.playerCount <= 3 ? 2 : remainingDefuses.length;
    deck = deck.concat(remainingDefuses.slice(0, maxExtraDefuses));

    // 12. Shuffle final deck
    deck = Deck.shuffle(deck);

    // 13. Set draw pile in game state
    GameState.setState({drawPile: deck});

    // 14. Log game start
    GameState.logAction({
        type: 'GAME_START',
        description: 'Game started with ' + config.playerCount + ' players'
    });

    // 15. Show game screen
    if (window.GameApp) {
        window.GameApp.showScreen('game-screen');
    }

    // 16. Initialize UI and events
    if (UIRenderer) {
        UIRenderer.init();
    }
    if (Events && !isInitialized) {
        Events.init();
        isInitialized = true;
    }

    // 16. Start first turn
    startTurn(firstPlayerIndex);

    debug('[GameFlow] Game initialized successfully');
}

// ========== TURN MANAGEMENT ==========

/**
 * Start a turn for the given player.
 * @param {number} playerId
 */
function startTurn(playerId) {
    const state = GameState.getState();
    const player = state.players[playerId];

    if (!player || !player.isAlive) {
        // Skip dead players
        handleTurnEnd();
        return;
    }

    GameState.setState({currentPlayerIndex: playerId});
    TurnEngine.startTurn(playerId);

    // Hot-seat: show pass screen
    if (HotSeat && HotSeat.isHotSeatMode()) {
        HotSeat.onTurnStart(playerId);
    }

    // AI turn: dispatch to AI controller
    if (player.isAI && AIController) {
        AIController.handleAITurn(playerId);
    }
}

/**
 * Handle end of turn — check win, advance to next player.
 */
function handleTurnEnd() {
    // Check win condition first
    if (checkWinCondition()) {
        return;
    }

    // Advance to next player
    const nextIndex = Player.getNextAlivePlayerIndex();
    if (nextIndex === -1) {
        debug('[GameFlow] No alive players found');
        endGame(null);
        return;
    }

    // Handle attack turns — same player goes again if they still owe turns
    const state = GameState.getState();
    if (state.attackTurnsRemaining > 1) {
        // Current player still has attack turns remaining
        GameState.setState({
            attackTurnsRemaining: state.attackTurnsRemaining - 1
        });
        startTurn(state.currentPlayerIndex);
        return;
    }

    // Attack turns exhausted (or no attack) — advance to next player
    if (state.attackTurnsRemaining > 0) {
        TurnEngine.deactivateAttack();
    }

    startTurn(nextIndex);
}

// ========== WIN CONDITION ==========

/**
 * Check if win condition is met (only 1 alive player).
 * @returns {boolean} true if game over
 */
function checkWinCondition() {
    const alivePlayers = Player.getAlivePlayers();
    if (alivePlayers.length <= 1) {
        const winner = alivePlayers.length === 1 ? alivePlayers[0] : null;
        endGame(winner);
        return true;
    }
    return false;
}

/**
 * End the game with a winner.
 * @param {Object} winner - Winning player or null
 */
function endGame(winner) {
    GameState.setState({
        gamePhase: 'game-over',
        activeModal: null
    });

    GameState.logAction({
        type: 'GAME_OVER',
        description: winner ? winner.name + ' wins!' : 'Game over — no winner'
    });

    if (UIRenderer) {
        UIRenderer.forceRender();
    }

    debug('[GameFlow] Game over. Winner:', winner ? winner.name : 'None');
}

// ========== PLAYER DEATH ==========

/**
 * Handle player death — check win, advance turn if needed.
 * @param {number} playerId
 */
function handlePlayerDeath(playerId) {
    const state = GameState.getState();
    const player = state.players[playerId];

    GameState.logAction({
        type: 'PLAYER_ELIMINATED',
        playerId: playerId,
        description: player.name + ' exploded and is eliminated!'
    });

    if (AI) {
        AI.clearPeekMemory(playerId);
    }

    if (checkWinCondition()) {
        return;
    }

    if (state.currentPlayerIndex === playerId) {
        handleTurnEnd();
    }
}

// ========== RESTART ==========

/**
 * Restart game — return to setup screen.
 */
function restartGame() {
    debug('[GameFlow] Restarting game...');

    GameState.reset();
    if (HotSeat) {
        HotSeat.reset();
    }
    if (Nope) {
        Nope.forceCloseNopeWindow();
    }

    if (window.GameApp) {
        window.GameApp.resetToSetupScreen();
    }
}

// ========== EFFECT EXECUTION ==========

/**
 * Handle post-resolution effects for card plays.
 * Shared by both human (Events) and AI (AIController) paths.
 * Handles:
 * - Shuffle: actually shuffle the draw pile
 * - See the Future: store peek cards in AI memory (if AI module present)
 *
 * @param {Object} effectResult - Result from CardEffects.resolveCardEffect
 * @param {number} playerId - Player who played the card
 */
function handleEffectPost(effectResult, playerId) {
    if (!effectResult || !effectResult.success) return;

    if (effectResult.effectType === 'shuffle') {
        CardEffects.executeShuffle();
        // Shuffle invalidates all AI peek memories (Issue #71, Bug 5)
        clearAllAIPeekMemory();
    }

    if (effectResult.effectType === 'see_the_future' && AI) {
        const state = GameState.getState();
        const peekedCards = state.drawPile.slice(-3).reverse();
        AI.rememberPeekedCards(playerId, peekedCards);
    }
}

/**
 * Clear peek memory for all alive AI players.
 * Called after draws and shuffles that invalidate the deck order.
 * (Issue #71, Bug 5)
 */
function clearAllAIPeekMemory() {
    if (!AI) return;
    const alivePlayers = Player.getAlivePlayers();
    alivePlayers.forEach(function (p) {
        if (p.isAI) AI.clearPeekMemory(p.id);
    });
}

/**
 * Central effect executor — checks nope resolution and executes.
 * @param {Object} effectResult - Result from CardEffects.resolveCardEffect
 * @param {number} playerId
 */
function executeEffect(effectResult, playerId) {
    if (!effectResult || !effectResult.success) return;

    if (effectResult.requiresNopeResolution) {
        const resolver = () => {
            handleEffectPost(effectResult, playerId);
        };

        Nope.openNopeWindow({
            type: 'play-card',
            cardType: effectResult.effectType,
            playerId: playerId,
            description: 'Effect: ' + (effectResult.description || effectResult.effectType),
            resolver: resolver
        });
    } else {
        handleEffectPost(effectResult, playerId);
    }
}

// ========== HOT-SEAT TRANSITION ==========

/**
 * Handle hot-seat turn transition.
 * @param {number} playerId
 */
function handleHotSeatTransition(playerId) {
    if (HotSeat && HotSeat.isHotSeatMode()) {
        HotSeat.onTurnStart(playerId);
    }
}

// ========== PUBLIC API ==========

const GameFlow = Object.freeze({
    initGame: initGame,
    startTurn: startTurn,
    handleTurnEnd: handleTurnEnd,
    handlePlayerDeath: handlePlayerDeath,
    checkWinCondition: checkWinCondition,
    endGame: endGame,
    restartGame: restartGame,
    executeEffect: executeEffect,
    handleEffectPost: handleEffectPost,
    handleHotSeatTransition: handleHotSeatTransition,
    clearAllAIPeekMemory: clearAllAIPeekMemory
});

export {GameFlow};
