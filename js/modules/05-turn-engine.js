/**
 * Module 5: Turn Engine
 *
 * Orchestrates turn flow and phase management:
 * - Turn start/end logic
 * - Card drawing and validation
 * - Exploding Kitten defuse flow
 * - Attack turn chaining
 * - Skip under Attack handling
 * - Phase management (play, draw, nope-window, defuse-placement, peek)
 *
 * @module TurnEngine
 * @requires Modules 1, 3, 4 (Constants, GameState, Player)
 * @exports {Object} TurnEngine with turn management methods
 */

import {GAME_CONFIG, debug} from './01-constants.js';
import {GameState} from './03-game-state.js';
import {Player} from './04-player.js';

debug('[Module 5: Turn Engine] Loading...');

// ========== TURN PHASE MANAGEMENT ==========

/**
 * Get current turn phase
 * @returns {string} Current phase
 */
function getTurnPhase() {
    return GameState.getStateProperty('turnPhase') || 'action';
}

/**
 * Set turn phase
 * @param {string} phase - New phase (draw, play, resolve, nope-window, etc.)
 * @returns {boolean} Success status
 */
function setTurnPhase(phase) {
    const validPhases = ['action', 'nope-window', 'defuse-placement', 'peek'];

    if (!validPhases.includes(phase)) {
        console.error(`[Module 5] Invalid phase: ${phase}`);
        return false;
    }

    return GameState.setStateProperty('turnPhase', phase);
}

// ========== TURN START/END ==========

/**
 * Start a player's turn
 * Resets turn state and sets phase to draw
 *
 * @param {number} playerId - Player ID
 * @returns {boolean} Success status
 */
function startTurn(playerId) {
    if (!Number.isInteger(playerId)) {
        console.error('[Module 5] startTurn: playerId must be integer');
        return false;
    }

    try {
        const state = GameState.getState();
        const player = Player.getPlayerById(playerId);

        if (!player) {
            debug(`[Module 5] startTurn: Player ${playerId} not found`);
            return false;
        }

        if (!player.isAlive) {
            debug(`[Module 5] startTurn: Player ${playerId} is not alive`);
            return false;
        }

        // Update state — apply pending attack for this player
        const pendingAttack = state.pendingAttackForNext || 0;
        const currentAttackRemaining = state.attackTurnsRemaining || 0;

        let newAttackRemaining;
        let newPendingForNext;
        if (pendingAttack > 0 && currentAttackRemaining > 0) {
            newAttackRemaining = currentAttackRemaining;
            newPendingForNext = pendingAttack;
        } else if (pendingAttack > 0) {
            newAttackRemaining = pendingAttack;
            newPendingForNext = 0;
        } else {
            newAttackRemaining = Math.max(0, currentAttackRemaining);
            newPendingForNext = 0;
        }

        const success = GameState.setState({
            currentPlayerIndex: playerId,
            turnPhase: 'action',
            cardsPlayed: [],
            attackTurnsRemaining: newAttackRemaining,
            pendingAttackForNext: newPendingForNext
        });

        if (success) {
            debug(
                `[Module 5] Turn started: ${player.name} (Attack turns remaining: ${currentAttackRemaining})`
            );

            GameState.logAction({
                type: 'TURN_START',
                playerId,
                playerName: player.name,
                description: `${player.name}'s turn started`
            });
        }

        return success;
    } catch (error) {
        console.error('[Module 5] startTurn error:', error);
        return false;
    }
}

/**
 * End current player's turn and advance to next
 * @returns {boolean} Success status
 */
function endTurn() {
    try {
        const state = GameState.getState();
        const currentPlayer = Player.getActivePlayer();

        if (!currentPlayer) {
            debug('[Module 5] endTurn: No active player');
            return false;
        }

        // Log action
        GameState.logAction({
            type: 'TURN_END',
            playerId: currentPlayer.id,
            playerName: currentPlayer.name,
            cardsPlayed: state.cardsPlayed.length,
            description: `${currentPlayer.name}'s turn ended`
        });

        // Advance to next player
        return advanceToNextPlayer();
    } catch (error) {
        console.error('[Module 5] endTurn error:', error);
        return false;
    }
}

/**
 * Advance to next alive player
 * @returns {boolean} Success status
 */
function advanceToNextPlayer() {
    try {
        const nextIndex = Player.getNextAlivePlayerIndex();

        if (nextIndex === -1) {
            debug('[Module 5] advanceToNextPlayer: No alive players');
            return false;
        }

        const success = GameState.setState({currentPlayerIndex: nextIndex});

        if (success) {
            const nextPlayer = Player.getPlayerById(nextIndex);
            debug(`[Module 5] Advanced to next player: ${nextPlayer.name}`);
        }

        return success;
    } catch (error) {
        console.error('[Module 5] advanceToNextPlayer error:', error);
        return false;
    }
}

// ========== CARD DRAWING ==========

/**
 * Draw a card from the deck
 * Handles Exploding Kitten draw and defuse placement
 *
 * @param {number} playerId - Player ID
 * @returns {Object} Result object with shape:
 *   { success: boolean, card: Object|null, error: string|null }
 */
function drawCard(playerId) {
    if (!Number.isInteger(playerId)) {
        console.error('[Module 5] drawCard: playerId must be integer');
        return {success: false, card: null, error: 'drawCard: playerId must be integer'};
    }

    try {
        const player = Player.getPlayerById(playerId);

        if (!player) {
            debug(`[Module 5] drawCard: Player ${playerId} not found`);
            return {
                success: false,
                card: null,
                error: `drawCard: Player ${playerId} not found`
            };
        }

        let drawnCard = null;

        // Draw top card via mutate
        GameState.mutate(function (state) {
            const drawPile = state.drawPile;
            if (drawPile.length === 0) {
                return;
            }
            drawnCard = drawPile.pop();

            // Record draw stat — only actual deck draws count,
            // not card transfers (favor, combo steals, five-different picks)
            state.players[playerId].stats.cardsDrawn++;
        });

        if (!drawnCard) {
            debug('[Module 5] drawCard: Draw pile is empty');
            return {success: false, card: null, error: 'drawCard: Draw pile is empty'};
        }

        // Log action — hide card details for non-EK draws (private information)
        // EK draws are public knowledge (player either defuses or explodes)
        if (drawnCard.type === 'exploding_kitten') {
            GameState.logAction({
                type: 'CARD_DRAWN',
                playerId,
                playerName: player.name,
                cardType: drawnCard.type,
                cardEmoji: drawnCard.emoji,
                description: `${player.name} drew an Exploding Kitten!`
            });
        } else {
            GameState.logAction({
                type: 'CARD_DRAWN',
                playerId,
                playerName: player.name,
                description: `${player.name} drew a card`
            });
        }

        // Handle Exploding Kitten — do NOT add to hand
        if (drawnCard.type === 'exploding_kitten') {
            debug(`[Module 5] ⚠️ EXPLODING KITTEN DRAWN by ${player.name}`);

            // Check if player has Defuse
            const defuseCard = Player.findCardInHand(playerId, 'defuse');

            if (defuseCard) {
                if (player.isAI) {
                    debug(
                        `[Module 5] ${player.name} (AI) has Defuse - deferring placement to AI controller`
                    );
                } else {
                    debug(`[Module 5] ${player.name} has Defuse - entering defuse placement`);

                    GameState.setState({
                        turnPhase: 'defuse-placement',
                        activeModal: 'defuse-modal',
                        modalData: {
                            playerId,
                            ekCard: drawnCard,
                            defuseCard
                        }
                    });
                }
            } else {
                debug(`[Module 5] ${player.name} has no Defuse - ELIMINATED`);

                // Move EK to discard (it was never in hand)
                GameState.mutate(function (state) {
                    state.discardPile.push(drawnCard);
                });

                // Kill player
                Player.killPlayer(playerId);

                // Update state
                GameState.setState({turnPhase: 'action'});
            }
        } else {
            // Regular card — add to hand
            Player.addCardToHand(playerId, drawnCard);
        }

        return {success: true, card: drawnCard, error: null};
    } catch (error) {
        console.error('[Module 5] drawCard error:', error);
        return {success: false, card: null, error: error.message};
    }
}

/**
 * Place Exploding Kitten back in draw pile (after using Defuse)
 * Player chooses position (handled by UI/Module 12)
 *
 * @param {Object} ekCard - Exploding Kitten card
 * @param {number} position - Position in deck (0 = top, deck.length = bottom)
 * @returns {boolean} Success status
 */
function placeExplodingKitten(ekCard, position = -1) {
    try {
        GameState.mutate(function (state) {
            const drawPile = state.drawPile;

            if (position < 0 || position > drawPile.length) {
                position = drawPile.length; // Default to bottom
            }

            drawPile.splice(position, 0, ekCard);
        });

        debug(`[Module 5] Exploding Kitten placed at position ${position} in deck`);

        return true;
    } catch (error) {
        console.error('[Module 5] placeExplodingKitten error:', error);
        return false;
    }
}

// ========== ATTACK MECHANICS ==========

/**
 * Activate Attack mode (player gets extra turns)
 * @param {number} turns - Number of turns granted (usually 2)
 * @returns {boolean} Success status
 */
function activateAttack(turns = 2) {
    return GameState.setState({
        pendingAttackForNext: turns
    });
}

/**
 * Deactivate Attack mode
 * @returns {boolean} Success status
 */
function deactivateAttack() {
    return GameState.setState({
        attackTurnsRemaining: 0
    });
}

/**
 * Check if current turn is under Attack
 * @returns {boolean} True if in Attack mode
 */
function isUnderAttack() {
    const state = GameState.getState();
    return state.attackTurnsRemaining > 0;
}

// ========== NOPE WINDOW ==========

/**
 * Open Nope window (players can nope the card)
 * Lasts 5 seconds before auto-closing
 *
 * @param {Object} card - Card being played
 * @returns {boolean} Success status
 */
function openNopeWindow(card) {
    return GameState.setState({
        nopeWindowActive: true,
        nopeWindowCard: card,
        nopeWindowExpires: Date.now() + GAME_CONFIG.NOPE_WINDOW_DURATION_MS
    });
}

/**
 * Close Nope window
 * @returns {boolean} Success status
 */
function closeNopeWindow() {
    return GameState.setState({
        nopeWindowActive: false,
        nopeWindowCard: null,
        nopeWindowExpires: null
    });
}

/**
 * Check if Nope window is still active
 * @returns {boolean} True if window still open
 */
function isNopeWindowActive() {
    const state = GameState.getState();

    if (!state.nopeWindowActive) {
        return false;
    }

    // Expiry timeout is managed by the Nope module (08-nope.js) via
    // windowExpiryTimeout — it calls closeNopeWindow() when expired.
    return true;
}

// ========== TURN SUMMARY ==========

/**
 * Get current turn summary
 * @returns {Object} Turn state summary
 */
function getTurnSummary() {
    const state = GameState.getState();
    const player = Player.getActivePlayer();

    return {
        currentPlayer: player ? player.name : 'None',
        playerId: player ? player.id : -1,
        phase: state.turnPhase,
        cardsPlayed: state.cardsPlayed.length,
        attackTurnsRemaining: state.attackTurnsRemaining,
        pendingAttackForNext: state.pendingAttackForNext,
        deckSize: state.drawPile.length,
        discardSize: state.discardPile.length,
        nopeWindowActive: state.nopeWindowActive
    };
}

// ========== PUBLIC API ==========

const TurnEngine = Object.freeze({
    startTurn,
    endTurn,
    drawCard,
    placeExplodingKitten,
    getTurnPhase,
    setTurnPhase,
    activateAttack,
    deactivateAttack,
    isUnderAttack,
    openNopeWindow,
    closeNopeWindow,
    isNopeWindowActive,
    getTurnSummary
});

export {TurnEngine};
