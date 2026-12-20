// Module 12 — Events (overview: TECHNICAL.md § Module 12)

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

let initialized = false;
let selectedComboCards = [];
const pendingTargetSelection = null;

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

function cardInHand(player, cardInstanceId) {
    return player.hand.some(function (c) {
        return c.instanceId === cardInstanceId;
    });
}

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

    if (card.type === 'defuse' || card.type === 'exploding_kitten') {
        debug('[Events] Cannot play', card.type, 'directly');
        return;
    }

    if (card.cornerIcon) {
        const sameType = player.hand.filter(function (c) {
            return c.type === card.type;
        });
        if (sameType.length >= 2) {
            GameState.setStateProperty('activeModal', 'combo-modal');
            selectedComboCards = [];
            return;
        }

        const catCards = player.hand.filter(function (c) {
            return c.cornerIcon;
        });
        const uniqueIcons = new Set(
            catCards.map(function (c) {
                return c.cornerIcon;
            })
        );
        if (uniqueIcons.size >= 5) {
            GameState.setStateProperty('activeModal', 'combo-modal');
            selectedComboCards = [];
            return;
        }

        playCard(cardInstanceId);
        return;
    }

    if (card.type === 'favor') {
        GameState.setState({
            activeModal: 'favor-target-modal',
            modalData: {playerId: player.id}
        });
        return;
    }

    playCard(cardInstanceId);
}

function playCard(cardInstanceId, targetId) {
    const v = validateTurn();
    if (!v.valid) return;

    const player = v.player;
    const card = player.hand.find(function (c) {
        return c.instanceId === cardInstanceId;
    });
    if (!card) return;

    Player.removeCardFromHand(player.id, cardInstanceId);

    GameState.mutate(function (state) {
        state.discardPile.push(card);
        state.lastPlayedCardId = card.instanceId;
    });

    const result = CardEffects.resolveCardEffect(card.type, player.id, targetId);

    if (result.requiresNopeResolution) {
        const resolver = () => {
            handleEffectUI(result, player.id);

            // See the Future: re-open peek modal after nope resolves
            if (card.type === 'see_the_future' && result.peekedCards) {
                GameState.setState({
                    activeModal: 'peek-modal',
                    modalData: {playerId: player.id, peekedCards: result.peekedCards}
                });
            }

            if (card.type === 'skip') {
                if (GameFlow && typeof GameFlow.handleTurnEnd === 'function') {
                    GameFlow.handleTurnEnd();
                }
            }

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
        handleEffectUI(result, player.id);
    }

    GameState.mutate(function (state) {
        state.cardsPlayed.push(cardInstanceId);
    });
}

function handleEffectUI(effectResult, playerId) {
    if (!effectResult || !effectResult.success) {
        debug('[Events] Effect failed:', effectResult ? effectResult.error : 'null');
        return;
    }

    if (GameFlow && typeof GameFlow.handleEffectPost === 'function') {
        GameFlow.handleEffectPost(effectResult, playerId);
    }

    // If effect sets a modal, it will be handled by UIRenderer
    if (effectResult.requiresUI) {
        return;
    }

    UIRenderer.forceRender();
}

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

    if (result.card && result.card.instanceId) {
        GameState.mutate(function (state) {
            state.lastDrawnCardId = result.card.instanceId;
        });
    }

    const state = GameState.getState();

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

function handleTargetSelect(targetPlayerId) {
    const state = GameState.getState();
    const modalData = state.modalData || {};
    const playerId = modalData.playerId;
    const comboInfo = modalData.comboInfo;
    const comboStage = modalData.comboStage;

    GameState.setState({activeModal: null, modalData: {}});

    if (comboInfo) {
        if (comboStage === 'three-kind-target') {
            GameState.setState({
                activeModal: 'three-kind-modal',
                modalData: {comboInfo: comboInfo, playerId: playerId, targetId: targetPlayerId}
            });
            return;
        }

        const comboResult = Combo.resolveCombo(comboInfo, playerId, targetPlayerId, null);
        if (!comboResult.success) {
            debug('[Events] Combo failed:', comboResult.error);
        }
        UIRenderer.forceRender();
        return;
    }

    // The favor card was not yet played — play it now with the target
    const player = state.players[playerId];
    const favorCard = player.hand.find(function (c) {
        return c.type === 'favor';
    });
    if (favorCard) {
        Player.removeCardFromHand(playerId, favorCard.instanceId);
        GameState.mutate(function (state) {
            state.discardPile.push(favorCard);
        });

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

    Player.removeCardFromHand(targetPlayerId, cardInstanceId);
    Player.addCardToHand(requesterId, card);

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

function handleNopeResponse(wantNope, playerId) {
    // In hot-seat mode, delegate entirely to the HotSeat controller which
    // manages the pass-screen queue, plays the nope card, and advances to
    // the next player. (Issue #71, Bug 2 — previously the "wantNope" branch
    // bypassed HotSeat, so the queue never advanced after a nope.)
    if (HotSeat && HotSeat.isHotSeatMode() && typeof HotSeat.handleNopeResponse === 'function') {
        HotSeat.handleNopeResponse(wantNope);
        return;
    }

    if (wantNope) {
        if (playerId === undefined) {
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
            Nope.closeNopeWindow();
        }
    } else {
        Nope.closeNopeWindow();
    }
}

function handleDefusePlace() {
    const state = GameState.getState();
    const modalData = state.modalData || {};
    const ekCard = modalData.ekCard;
    const playerId = modalData.playerId;

    if (!ekCard || playerId === undefined) {
        debug('[Events] Missing defuse data');
        return;
    }

    const position = UIRenderer.getDefusePosition();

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

    TurnEngine.placeExplodingKitten(ekCard, position);

    GameState.setState({activeModal: null, modalData: {}});

    GameState.logAction({
        type: 'DEFUSED',
        playerId: playerId,
        description:
            player.name + ' defused the Exploding Kitten and placed it at position ' + position
    });

    if (GameFlow && typeof GameFlow.handleTurnEnd === 'function') {
        GameFlow.handleTurnEnd();
    }
}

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

function handleComboCardToggle(cardInstanceId) {
    const idx = selectedComboCards.indexOf(cardInstanceId);
    if (idx !== -1) {
        selectedComboCards.splice(idx, 1);
    } else {
        selectedComboCards.push(cardInstanceId);
    }
}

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

    const cardsToRemove = selectedComboCards.slice();

    GameState.setState({activeModal: null});
    selectedComboCards = [];

    Combo.removeComboCards(player.id, cardsToRemove);

    if (comboInfo.comboType === 'three_of_a_kind') {
        const resolver = () => {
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

    if (comboInfo.comboType === 'two_of_a_kind') {
        const resolver = () => {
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

    if (comboInfo.comboType === 'five_different') {
        const state = GameState.getState();
        const discardPile = state.discardPile;
        const resolver = () => {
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

    GameState.setState({activeModal: null, modalData: {}});

    const result = Combo.resolveCombo(comboInfo, playerId, targetId, namedCard);
    if (!result.success) {
        debug('[Events] Combo failed:', result.error);
    }
    UIRenderer.forceRender();
}

function handleDiscardPick(cardInstanceId) {
    // Don't use validateTurn() — discard browser modal is active
    const state = GameState.getState();
    const modalData = state.modalData || {};
    const playerId = modalData.playerId;

    if (playerId === undefined) {
        debug('[Events] Missing discard pick data');
        return;
    }

    Combo.pickFromDiscard(playerId, cardInstanceId);

    GameState.setState({activeModal: null, modalData: {}});
}

function handlePlayAgain() {
    if (GameFlow && typeof GameFlow.restartGame === 'function') {
        GameFlow.restartGame();
    } else {
        window.GameApp.resetToSetupScreen();
    }
}

function handleKeyboard(e) {
    const gameScreen = document.getElementById('game-screen');
    if (!gameScreen || !gameScreen.classList.contains('screen--active')) return;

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
            handleEndTurnClick();
            break;
        case 'escape': {
            // Close active modal via state — UIRenderer handles DOM
            const state = GameState.getState();
            if (state.activeModal) {
                if (MANDATORY_MODALS.has(state.activeModal)) {
                    break;
                }
                if (state.activeModal === 'combo-modal') {
                    clearComboSelection();
                }
                GameState.setState({activeModal: null, modalData: {}});
            }
            break;
        }
    }
}

function init() {
    if (initialized) return;
    initialized = true;

    const drawBtn = document.getElementById('draw-btn');
    if (drawBtn) drawBtn.addEventListener('click', handleDrawClick);

    const endTurnBtn = document.getElementById('end-turn-btn');
    if (endTurnBtn) endTurnBtn.addEventListener('click', handleEndTurnClick);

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

    const defuseConfirmBtn = document.getElementById('defuse-confirm-btn');
    if (defuseConfirmBtn) defuseConfirmBtn.addEventListener('click', handleDefusePlace);

    const comboConfirmBtn = document.getElementById('combo-confirm-btn');
    if (comboConfirmBtn) comboConfirmBtn.addEventListener('click', handleComboSubmit);

    const threeKindConfirmBtn = document.getElementById('three-kind-confirm-btn');
    if (threeKindConfirmBtn) threeKindConfirmBtn.addEventListener('click', handleThreeKindName);

    const playAgainBtn = document.getElementById('play-again-btn');
    if (playAgainBtn) playAgainBtn.addEventListener('click', handlePlayAgain);

    document.addEventListener('keydown', handleKeyboard);

    debug('[Module 12] Event listeners attached');
}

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
