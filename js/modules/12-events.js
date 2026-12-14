/**
 * Module 12: Event Handler / Input Controller
 *
 * Routes user inputs to appropriate game logic handlers:
 * - Hand card clicks (play card)
 * - Draw/End turn buttons
 * - Target selection (Favor, combos)
 * - Modal interactions (defuse placement, favor give, nope, discard pick, three-kind)
 * - Combo builder multi-select
 * - Keyboard shortcuts (D=draw, S=skip, Esc=cancel)
 *
 * @module Events
 * @requires Modules 3-10, GameApp
 * @exports {Object} Events
 */

import {debug} from './01-constants.js';
import {GameState} from './03-game-state.js';
import {Player} from './04-player.js';
import {TurnEngine} from './05-turn-engine.js';
import {CardEffects} from './06-card-effects.js';
import {Combo} from './07-combo.js';
import {Nope} from './08-nope.js';
import {UIRenderer} from './10-ui-renderer.js';
import {HotSeat} from './11-hotseat.js';
import {GameFlow} from './13-flow.js';
import {AI} from './09-ai.js';

// Mandatory modals cannot be dismissed via backdrop click or Escape —
// they require completing the required action (place EK, give a card).
const MANDATORY_MODALS = new Set(['defuse-modal', 'favor-give-modal']);

debug('[Module 12: Event Handler] Loading...');

// ========== STATE ==========

let initialized = false;
let selectedComboCards = [];
const pendingTargetSelection = null; // { type: 'favor'|'combo', comboInfo }

// ========== VALIDATION ==========

/**
 * Validate that it's the current player's turn and they can act.
 * @private
 * @returns {Object} { valid, player, state }
 */
function validateTurn() {
    const state = GameState.getState();
    const player = state.players[state.currentPlayerIndex];
    if (!player) return {valid: false, error: 'No current player'};
    if (!player.isAlive) return {valid: false, error: 'Current player is dead'};
    if (!player.isHuman) return {valid: false, error: 'Not human player turn'};
    if (state.nopeWindowActive) return {valid: false, error: 'Nope window active'};
    if (state.activeModal) return {valid: false, error: 'Modal active'};
    return {valid: true, player: player, state: state};
}

/**
 * Check if a card is in the current player's hand.
 * @private
 */
function cardInHand(player, cardInstanceId) {
    return player.hand.some(function (c) {
        return c.instanceId === cardInstanceId;
    });
}

// ========== CARD CLICK HANDLER ==========

/**
 * Handle a card click from the player's hand.
 * @param {string} cardInstanceId - Instance ID of clicked card
 */
function handleCardClick(cardInstanceId) {
    const v = validateTurn();
    if (!v.valid) {
        debug('[Events] Cannot play card:', v.error);
        return;
    }

    const player = v.player;
    if (!cardInHand(player, cardInstanceId)) {
        debug('[Events] Card not in hand');
        return;
    }

    const card = player.hand.find(function (c) {
        return c.instanceId === cardInstanceId;
    });
    if (!card) return;

    // Don't allow playing Defuse or Exploding Kitten directly
    if (card.type === 'defuse' || card.type === 'exploding_kitten') {
        debug('[Events] Cannot play', card.type, 'directly');
        return;
    }

    // Cat cards — check for combo potential or play individually
    if (card.cornerIcon) {
        // Check if player has matching cat cards for a pair/triple combo
        const sameType = player.hand.filter(function (c) {
            return c.type === card.type;
        });
        if (sameType.length >= 2) {
            // Open combo modal for selection
            GameState.setStateProperty('activeModal', 'combo-modal');
            selectedComboCards = [];
            return;
        }

        // Check if player has 5 different cat cards for Five Different combo
        const catCards = player.hand.filter(function (c) {
            return c.cornerIcon;
        });
        const uniqueIcons = new Set(
            catCards.map(function (c) {
                return c.cornerIcon;
            })
        );
        if (uniqueIcons.size >= 5) {
            // Open combo modal for selection
            GameState.setStateProperty('activeModal', 'combo-modal');
            selectedComboCards = [];
            return;
        }

        // Single cat card — no effect, just discard
        playCard(cardInstanceId);
        return;
    }

    // Favor requires target selection
    if (card.type === 'favor') {
        // Open favor target modal
        GameState.setState({
            activeModal: 'favor-target-modal',
            modalData: {playerId: player.id}
        });
        return;
    }

    // All other cards — play directly
    playCard(cardInstanceId);
}

/**
 * Play a card — resolve effect, handle nope, discard.
 * @private
 * @param {string} cardInstanceId
 * @param {number} targetId - Optional target for favor
 */
function playCard(cardInstanceId, targetId) {
    const v = validateTurn();
    if (!v.valid) return;

    const player = v.player;
    const card = player.hand.find(function (c) {
        return c.instanceId === cardInstanceId;
    });
    if (!card) return;

    // Remove card from hand
    Player.removeCardFromHand(player.id, cardInstanceId);

    // Add to discard pile
    GameState.mutate(function (state) {
        state.discardPile.push(card);
        state.lastPlayedCardId = card.instanceId;
    });

    // Resolve card effect
    const result = CardEffects.resolveCardEffect(card.type, player.id, targetId);

    if (result.requiresNopeResolution) {
        // Open nope window with resolver
        const resolver = () => {
            // Effect proceeds — handle UI modals
            handleEffectUI(result, player.id);

            // See the Future: re-open peek modal after nope resolves
            if (card.type === 'see_the_future' && result.peekedCards) {
                GameState.setState({
                    activeModal: 'peek-modal',
                    modalData: {playerId: player.id, peekedCards: result.peekedCards}
                });
            }

            // Skip card ends the turn (no draw needed)
            if (card.type === 'skip') {
                if (GameFlow && typeof GameFlow.handleTurnEnd === 'function') {
                    GameFlow.handleTurnEnd();
                }
            }

            // Attack card ends the turn (next player gets 2 turns)
            if (card.type === 'attack') {
                // Activate attack only after nope resolves (Issue #71, Bug 3)
                if (result.turnsGranted) {
                    TurnEngine.activateAttack(result.turnsGranted);
                }
                if (GameFlow && typeof GameFlow.handleTurnEnd === 'function') {
                    GameFlow.handleTurnEnd();
                }
            }

            // Shuffle effect is handled by handleEffectUI → handleEffectPost
            // → CardEffects.executeShuffle() above; no inline logic needed here.
        };
        Nope.openNopeWindow({
            type: 'play-card',
            cardType: card.type,
            playerId: player.id,
            targetId: targetId,
            description: player.name + ' plays ' + (card.name || card.type),
            resolver: resolver
        });
    } else {
        // No nope needed — handle effect UI directly
        handleEffectUI(result, player.id);
    }

    // Track played card in state
    GameState.mutate(function (state) {
        state.cardsPlayed.push(cardInstanceId);
    });
}

/**
 * Handle effect UI (modals) after card resolution.
 * @private
 */
function handleEffectUI(effectResult, playerId) {
    if (!effectResult || !effectResult.success) {
        debug('[Events] Effect failed:', effectResult ? effectResult.error : 'null');
        return;
    }

    // Use shared post-effect handler for shuffle/see_the_future
    if (GameFlow && typeof GameFlow.handleEffectPost === 'function') {
        GameFlow.handleEffectPost(effectResult, playerId);
    }

    // If effect sets a modal, it will be handled by UIRenderer
    if (effectResult.requiresUI) {
        return;
    }

    // For non-UI effects, just update state
    UIRenderer.forceRender();
}

// ========== DRAW BUTTON ==========

/**
 * Handle draw card button click.
 */
function handleDrawClick() {
    const v = validateTurn();
    if (!v.valid) {
        debug('[Events] Cannot draw:', v.error);
        return;
    }

    const result = TurnEngine.drawCard(v.player.id);
    if (!result.success) {
        debug('[Events] Draw failed:', result.error);
        return;
    }

    // Drawing a card invalidates all AI See-the-Future memories (Issue #71, Bug 5)
    if (GameFlow && typeof GameFlow.clearAllAIPeekMemory === 'function') {
        GameFlow.clearAllAIPeekMemory();
    }

    // Track the drawn card for the slide-to-hand animation
    if (result.card && result.card.instanceId) {
        GameState.mutate(function (state) {
            state.lastDrawnCardId = result.card.instanceId;
        });
    }

    const state = GameState.getState();

    // If defuse modal is open (drew EK, has defuse) — wait for defuse placement
    if (state.activeModal === 'defuse-modal') {
        return;
    }

    // If player died (drew EK, no defuse) — TurnEngine already killed them
    if (!state.players[v.player.id] || !state.players[v.player.id].isAlive) {
        if (GameFlow && typeof GameFlow.handlePlayerDeath === 'function') {
            GameFlow.handlePlayerDeath(v.player.id);
        }
        return;
    }

    // Normal draw — defer turn end so the draw animation is visible
    requestAnimationFrame(function () {
        if (GameFlow && typeof GameFlow.handleTurnEnd === 'function') {
            GameFlow.handleTurnEnd();
        }
    });
}

// ========== END TURN BUTTON ==========

/**
 * Handle end turn button click.
 */
function handleEndTurnClick() {
    const v = validateTurn();
    if (!v.valid) {
        debug('[Events] Cannot end turn:', v.error);
        return;
    }

    // End Turn ALWAYS draws a card. Skip and Attack exempt themselves by
    // calling GameFlow.handleTurnEnd() directly from their nope resolver —
    // they never reach this function. So if we are here, the player must
    // draw to end their turn (Issue #71, Bug 1).
    handleDrawClick();
}

// ========== TARGET SELECTION ==========

/**
 * Handle target selection for Favor or combo.
 * @param {number} targetPlayerId
 */
function handleTargetSelect(targetPlayerId) {
    const state = GameState.getState();
    const modalData = state.modalData || {};
    const playerId = modalData.playerId;
    const comboInfo = modalData.comboInfo;
    const comboStage = modalData.comboStage;

    // Close target modal
    GameState.setState({activeModal: null, modalData: {}});

    // Handle combo target selection
    if (comboInfo) {
        if (comboStage === 'three-kind-target') {
            // Three of a kind: now open naming modal with target selected
            GameState.setState({
                activeModal: 'three-kind-modal',
                modalData: {comboInfo: comboInfo, playerId: playerId, targetId: targetPlayerId}
            });
            return;
        }

        // Two of a kind: resolve combo with target
        const comboResult = Combo.resolveCombo(comboInfo, playerId, targetPlayerId, null);
        if (!comboResult.success) {
            debug('[Events] Combo failed:', comboResult.error);
        }
        UIRenderer.forceRender();
        return;
    }

    // Handle favor target selection
    // The favor card was not yet played — play it now with the target
    const player = state.players[playerId];
    const favorCard = player.hand.find(function (c) {
        return c.type === 'favor';
    });
    if (favorCard) {
        // Remove favor card from hand and add to discard
        Player.removeCardFromHand(playerId, favorCard.instanceId);
        GameState.mutate(function (state) {
            state.discardPile.push(favorCard);
        });

        // Open nope window for favor, then resolve the favor transfer
        const favorResult = CardEffects.resolveCardEffect('favor', playerId, targetPlayerId);
        const resolver = () => {
            const favorState = GameState.getState();
            const favorTarget = favorState.players[targetPlayerId];
            // If the target is an AI, the AI chooses which card to give.
            // Do NOT reveal the AI's hand to the human — just transfer a card.
            if (favorTarget && favorTarget.isAI) {
                const chosenId = AI.aiChooseFavorCard(targetPlayerId);
                if (chosenId) {
                    const giveCard = favorTarget.hand.find(function (c) {
                        return c.instanceId === chosenId;
                    });
                    if (giveCard) {
                        Player.removeCardFromHand(targetPlayerId, chosenId);
                        Player.addCardToHand(playerId, giveCard);
                        GameState.logAction({
                            type: 'FAVER_GIVEN',
                            playerId: targetPlayerId,
                            description:
                                favorTarget.name +
                                ' gave a card to ' +
                                favorState.players[playerId].name
                        });
                    }
                }
                GameState.setState({activeModal: null, modalData: {}});
            } else {
                // Target is human — open favor-give modal so they choose a card
                GameState.setState({
                    activeModal: 'favor-give-modal',
                    modalData: {targetPlayerId: targetPlayerId, requesterId: playerId}
                });
            }
        };
        Nope.openNopeWindow({
            type: 'play-card',
            cardType: 'favor',
            playerId: playerId,
            targetId: targetPlayerId,
            description: player.name + ' plays Favor on ' + state.players[targetPlayerId].name,
            resolver: resolver
        });
    }
}

// ========== FAVOR GIVE ==========

/**
 * Handle favor give — target player gives a card.
 * @param {string} cardInstanceId - Card to give
 */
function handleFavorGive(cardInstanceId) {
    const state = GameState.getState();
    const modalData = state.modalData || {};
    const targetPlayerId = modalData.targetPlayerId;
    const requesterId = modalData.requesterId;

    if (targetPlayerId === undefined || requesterId === undefined) {
        debug('[Events] Missing favor data');
        return;
    }

    const targetPlayer = state.players[targetPlayerId];
    const card = targetPlayer.hand.find(function (c) {
        return c.instanceId === cardInstanceId;
    });
    if (!card) return;

    // Transfer card
    Player.removeCardFromHand(targetPlayerId, cardInstanceId);
    Player.addCardToHand(requesterId, card);

    // Close modal
    GameState.setState({activeModal: null, modalData: {}});

    GameState.logAction({
        type: 'FAVER_GIVEN',
        playerId: targetPlayerId,
        description: targetPlayer.name + ' gave a card to ' + state.players[requesterId].name
    });

    // If the requester is an AI, resume its turn — it was waiting for the
    // human to choose which card to give up.
    const requester = state.players[requesterId];
    if (requester && requester.isAI) {
        if (window.AIController && typeof window.AIController.scheduleNextAIAction === 'function') {
            window.AIController.scheduleNextAIAction(requesterId);
        } else if (GameFlow && typeof GameFlow.handleTurnEnd === 'function') {
            GameFlow.handleTurnEnd();
        }
    }
}

// ========== NOPE RESPONSE ==========

/**
 * Handle nope response from player.
 * @param {boolean} wantNope - Whether player wants to nope
 * @param {number} [playerId] - Player responding (optional, defaults to current)
 */
function handleNopeResponse(wantNope, playerId) {
    // In hot-seat mode, delegate entirely to the HotSeat controller which
    // manages the pass-screen queue, plays the nope card, and advances to
    // the next player. (Issue #71, Bug 2 — previously the "wantNope" branch
    // bypassed HotSeat, so the queue never advanced after a nope.)
    if (HotSeat && HotSeat.isHotSeatMode() && typeof HotSeat.handleNopeResponse === 'function') {
        HotSeat.handleNopeResponse(wantNope);
        return;
    }

    // AI mode
    if (wantNope) {
        if (playerId === undefined) {
            // AI mode — find the human player who can nope
            const eligiblePlayers = Nope.getEligibleNopePlayers();
            const humanEligible = eligiblePlayers.find(function (p) {
                const player = Player.getPlayerById(p.id);
                return player && player.isHuman;
            });
            if (humanEligible) {
                playerId = humanEligible.id;
            }
        }

        if (playerId !== null && playerId !== undefined) {
            Nope.playNope(playerId);
        } else {
            // No eligible human player — close the nope window
            Nope.closeNopeWindow();
        }
    } else {
        // Player declines — close nope window
        Nope.closeNopeWindow();
    }
}

// ========== DEFUSE PLACEMENT ==========

/**
 * Handle defuse placement — put EK back in deck at chosen position.
 */
function handleDefusePlace() {
    const state = GameState.getState();
    const modalData = state.modalData || {};
    const ekCard = modalData.ekCard;
    const playerId = modalData.playerId;

    if (!ekCard || playerId === undefined) {
        debug('[Events] Missing defuse data');
        return;
    }

    // Get position from UI
    const position = UIRenderer.getDefusePosition();

    // Remove defuse card from player's hand
    const player = state.players[playerId];
    const defuseCard = player.hand.find(function (c) {
        return c.type === 'defuse';
    });
    if (defuseCard) {
        Player.removeCardFromHand(playerId, defuseCard.instanceId);
        GameState.mutate(function (state) {
            state.discardPile.push(defuseCard);
        });
    }

    // Place EK back in deck
    TurnEngine.placeExplodingKitten(ekCard, position);

    // Close modal
    GameState.setState({activeModal: null, modalData: {}});

    GameState.logAction({
        type: 'DEFUSED',
        playerId: playerId,
        description:
            player.name + ' defused the Exploding Kitten and placed it at position ' + position
    });

    // End turn after defusing
    if (GameFlow && typeof GameFlow.handleTurnEnd === 'function') {
        GameFlow.handleTurnEnd();
    }
}

// ========== COMBO HANDLING ==========

/**
 * Clear combo card selection state.
 * Called when combo modal is closed/cancelled.
 */
function clearComboSelection() {
    selectedComboCards = [];
    const comboSelector = document.getElementById('combo-card-selector');
    if (comboSelector) {
        const selectedCards = comboSelector.querySelectorAll('.card--selected');
        selectedCards.forEach(function (el) {
            el.classList.remove('card--selected');
        });
    }
}

/**
 * Handle combo card selection toggle.
 * @param {string} cardInstanceId
 */
function handleComboCardToggle(cardInstanceId) {
    const idx = selectedComboCards.indexOf(cardInstanceId);
    if (idx !== -1) {
        selectedComboCards.splice(idx, 1);
    } else {
        selectedComboCards.push(cardInstanceId);
    }
}

/**
 * Handle combo submit — validate and resolve combo.
 */
function handleComboSubmit() {
    // Don't use validateTurn() — combo modal is active, which would block it
    const state = GameState.getState();
    const player = state.players[state.currentPlayerIndex];
    if (!player || !player.isAlive || !player.isHuman) return;

    if (selectedComboCards.length < 2) {
        debug('[Events] Need at least 2 cards for combo');
        return;
    }

    const cards = selectedComboCards
        .map(function (id) {
            return player.hand.find(function (c) {
                return c.instanceId === id;
            });
        })
        .filter(Boolean);

    if (cards.length !== selectedComboCards.length) {
        debug('[Events] Some cards not found in hand');
        return;
    }

    const comboInfo = Combo.detectCombo(cards);
    if (!comboInfo) {
        debug('[Events] Invalid combo');
        return;
    }

    // Save selected cards before clearing
    const cardsToRemove = selectedComboCards.slice();

    // Close combo modal
    GameState.setState({activeModal: null});
    selectedComboCards = [];

    // Remove combo cards from hand and add to discard
    Combo.removeComboCards(player.id, cardsToRemove);

    // For three of a kind, open nope window then target selection + naming
    if (comboInfo.comboType === 'three_of_a_kind') {
        const resolver = () => {
            // After nope resolves, open target selection modal
            GameState.setState({
                activeModal: 'favor-target-modal',
                modalData: {
                    playerId: player.id,
                    comboInfo: comboInfo,
                    comboStage: 'three-kind-target'
                }
            });
        };
        Nope.openNopeWindow({
            type: 'combo',
            cardType: 'three_of_a_kind',
            comboInfo: comboInfo,
            playerId: player.id,
            description: player.name + ' plays Three of a Kind combo',
            resolver: resolver
        });
        return;
    }

    // For two of a kind, open nope window then target selection
    if (comboInfo.comboType === 'two_of_a_kind') {
        const resolver = () => {
            // After nope resolves, open target selection modal
            GameState.setState({
                activeModal: 'favor-target-modal',
                modalData: {
                    playerId: player.id,
                    comboInfo: comboInfo,
                    comboStage: 'two-of-a-kind-target'
                }
            });
        };
        Nope.openNopeWindow({
            type: 'combo',
            cardType: 'two_of_a_kind',
            comboInfo: comboInfo,
            playerId: player.id,
            description: player.name + ' plays Two of a Kind combo',
            resolver: resolver
        });
        return;
    }

    // For five different, route through nope window
    if (comboInfo.comboType === 'five_different') {
        const state = GameState.getState();
        const discardPile = state.discardPile;
        const resolver = () => {
            // After nope resolves, open discard browser modal
            GameState.setState({
                activeModal: 'discard-browser-modal',
                modalData: {comboInfo: comboInfo, playerId: player.id, discardPile: discardPile}
            });
        };
        Nope.openNopeWindow({
            type: 'combo',
            cardType: 'five_different',
            comboInfo: comboInfo,
            playerId: player.id,
            description: player.name + ' plays Five Different combo',
            resolver: resolver
        });
        return;
    }
}

// ========== THREE OF A KIND NAMING ==========

/**
 * Handle three of a kind card naming.
 */
function handleThreeKindName() {
    // Don't use validateTurn() — three-kind modal is active
    const state = GameState.getState();
    const modalData = state.modalData || {};
    const comboInfo = modalData.comboInfo;
    const playerId = modalData.playerId;
    const targetId = modalData.targetId;

    if (!comboInfo || playerId === undefined || targetId === undefined) {
        debug('[Events] Missing three-kind data');
        return;
    }

    const namedCard = UIRenderer.getSelectedCardName();

    // Close modal
    GameState.setState({activeModal: null, modalData: {}});

    // Resolve combo with target and named card
    const result = Combo.resolveCombo(comboInfo, playerId, targetId, namedCard);
    if (!result.success) {
        debug('[Events] Combo failed:', result.error);
    }
    UIRenderer.forceRender();
}

// ========== DISCARD PICK ==========

/**
 * Handle discard pile card pick (for Five Different combo).
 * @param {string} cardInstanceId
 */
function handleDiscardPick(cardInstanceId) {
    // Don't use validateTurn() — discard browser modal is active
    const state = GameState.getState();
    const modalData = state.modalData || {};
    const playerId = modalData.playerId;

    if (playerId === undefined) {
        debug('[Events] Missing discard pick data');
        return;
    }

    // Pick card from discard
    Combo.pickFromDiscard(playerId, cardInstanceId);

    // Close modal
    GameState.setState({activeModal: null, modalData: {}});
}

// ========== PLAY AGAIN ==========

/**
 * Handle play again button click.
 */
function handlePlayAgain() {
    if (GameFlow && typeof GameFlow.restartGame === 'function') {
        GameFlow.restartGame();
    } else {
        window.GameApp.resetToSetupScreen();
    }
}

// ========== KEYBOARD SHORTCUTS ==========

/**
 * Handle keyboard shortcuts.
 * @private
 */
function handleKeyboard(e) {
    // Only process if game screen is active
    const gameScreen = document.getElementById('game-screen');
    if (!gameScreen || !gameScreen.classList.contains('screen--active')) return;

    // Don't process if typing in an input
    if (
        e.target.tagName === 'INPUT' ||
        e.target.tagName === 'SELECT' ||
        e.target.tagName === 'TEXTAREA'
    )
        return;

    switch (e.key.toLowerCase()) {
        case 'd':
            handleDrawClick();
            break;
        case 's':
            // Skip = end turn
            handleEndTurnClick();
            break;
        case 'escape': {
            // Close active modal via state — UIRenderer handles DOM
            const state = GameState.getState();
            if (state.activeModal) {
                // Mandatory modals cannot be dismissed via Escape
                if (MANDATORY_MODALS.has(state.activeModal)) {
                    break;
                }
                // Clear combo selection if closing combo modal
                if (state.activeModal === 'combo-modal') {
                    clearComboSelection();
                }
                GameState.setState({activeModal: null, modalData: {}});
            }
            break;
        }
    }
}

// ========== EVENT LISTENER SETUP ==========

/**
 * Set up all DOM event listeners.
 * Called on initialization.
 */
function init() {
    if (initialized) return;
    initialized = true;

    // Draw button
    const drawBtn = document.getElementById('draw-btn');
    if (drawBtn) drawBtn.addEventListener('click', handleDrawClick);

    // End turn button
    const endTurnBtn = document.getElementById('end-turn-btn');
    if (endTurnBtn) endTurnBtn.addEventListener('click', handleEndTurnClick);

    // Nope buttons
    const nopeYesBtn = document.getElementById('nope-yes-btn');
    if (nopeYesBtn)
        nopeYesBtn.addEventListener('click', function () {
            handleNopeResponse(true);
        });

    const nopeNoBtn = document.getElementById('nope-no-btn');
    if (nopeNoBtn)
        nopeNoBtn.addEventListener('click', function () {
            handleNopeResponse(false);
        });

    // Defuse confirm
    const defuseConfirmBtn = document.getElementById('defuse-confirm-btn');
    if (defuseConfirmBtn) defuseConfirmBtn.addEventListener('click', handleDefusePlace);

    // Combo confirm
    const comboConfirmBtn = document.getElementById('combo-confirm-btn');
    if (comboConfirmBtn) comboConfirmBtn.addEventListener('click', handleComboSubmit);

    // Three of a kind confirm
    const threeKindConfirmBtn = document.getElementById('three-kind-confirm-btn');
    if (threeKindConfirmBtn) threeKindConfirmBtn.addEventListener('click', handleThreeKindName);

    // Play again
    const playAgainBtn = document.getElementById('play-again-btn');
    if (playAgainBtn) playAgainBtn.addEventListener('click', handlePlayAgain);

    // Keyboard shortcuts
    document.addEventListener('keydown', handleKeyboard);

    debug('[Module 12] Event listeners attached');
}

// ========== PUBLIC API ==========

const Events = Object.freeze({
    init: init,
    handleCardClick: handleCardClick,
    handleDrawClick: handleDrawClick,
    handleEndTurnClick: handleEndTurnClick,
    handleTargetSelect: handleTargetSelect,
    handleNopeResponse: handleNopeResponse,
    handleDefusePlace: handleDefusePlace,
    handleFavorGive: handleFavorGive,
    handleComboSubmit: handleComboSubmit,
    handleComboCardToggle: handleComboCardToggle,
    clearComboSelection: clearComboSelection,
    handleThreeKindName: handleThreeKindName,
    handleDiscardPick: handleDiscardPick,
    handlePlayAgain: handlePlayAgain
});

export {Events};
