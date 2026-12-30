// Module 12 — Events (overview: TECHNICAL.md § Module 12)

import {debug, GameState, Player, TurnEngine, CardEffects, Combo, Nope, AI} from '@ek/game-core';
import {UIRenderer} from './10-ui-renderer.js';
import {OnlineClient} from './15-online-client.js';
import {GameFlow} from './13-flow.js';
import {Sound} from './16-sound.js';
import {previewComboHighlight, toggleComboHighlight} from './ui/combo-highlight.js';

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

/**
 * Work out who a Favor (or steal combo) may target.
 *
 * A 2-player game leaves exactly one eligible opponent, so spending a click
 * on a one-option modal is pointless. Callers auto-target when
 * `shouldAutoTarget` is true and otherwise fall back to the modal.
 * Dead players are never eligible, and the requester never targets themselves.
 *
 * @param {Array<{id: number, isAlive: boolean}>} players - All players in the game
 * @param {number} playerId - The player requesting a card
 * @returns {{eligibleTargets: Array<object>, shouldAutoTarget: boolean, autoTargetId: number|null}}
 */
function getFavorTargetDecision(players, playerId) {
    const eligibleTargets = (players || []).filter(function (p) {
        return p.isAlive && p.id !== playerId;
    });
    const onlyTarget = eligibleTargets.length === 1 ? eligibleTargets[0] : null;
    return {
        eligibleTargets: eligibleTargets,
        shouldAutoTarget: onlyTarget !== null,
        autoTargetId: onlyTarget ? onlyTarget.id : null
    };
}

/**
 * Resolve a Favor-style target: auto-target the only alive opponent, or open
 * the target modal when there is a real choice. Combo callers pass their
 * combo data so `handleTargetSelect` can continue the combo flow.
 *
 * @param {number} playerId - The player requesting a card
 * @param {object|null} comboContext - Extra modal data for combo paths
 */
function resolveFavorTargetOrOpenModal(playerId, comboContext) {
    const state = GameState.getState();
    const decision = getFavorTargetDecision(state.players, playerId);
    // Mark plain Favor requests so a lost combo context can never fall through
    // to the favor branch.
    const modalData = Object.assign(
        {playerId: playerId, favorTarget: !comboContext},
        comboContext || {}
    );

    if (decision.shouldAutoTarget) {
        // Seed modalData so handleTargetSelect can resolve this exactly like
        // a modal click, then resolve without the pointless one-option pick.
        GameState.setState({activeModal: null, modalData: modalData});
        handleTargetSelect(decision.autoTargetId);
        return;
    }

    GameState.setState({
        activeModal: 'favor-target-modal',
        modalData: modalData
    });
}

function handleOnlineCardClick(cardInstanceId) {
    const state = GameState.getState();
    const myId = OnlineClient.myPlayerId();
    const player = state.players[state.currentPlayerIndex];

    if (!player || player.id !== myId) return;
    if (state.gamePhase !== 'active' || state.nopeWindowActive || state.activeModal) return;

    const card = player.hand.find(function (c) {
        return c.instanceId === cardInstanceId;
    });
    if (!card) return;
    if (card.type === 'defuse' || card.type === 'exploding_kitten') return;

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

        OnlineClient.playCard(cardInstanceId);
        return;
    }

    if (card.type === 'favor') {
        const decision = getFavorTargetDecision(state.players, myId);
        if (decision.shouldAutoTarget) {
            OnlineClient.playCard(cardInstanceId, decision.autoTargetId);
            return;
        }
        // Purely local pre-pick: the next server push cannot arrive before an
        // intent is sent, so this modal only exists until a target is chosen.
        GameState.setState({
            activeModal: 'favor-target-modal',
            modalData: {
                playerId: myId,
                favorTarget: true,
                cardInstanceId: cardInstanceId
            }
        });
        return;
    }

    OnlineClient.playCard(cardInstanceId);
}

function handleCardClick(cardInstanceId) {
    if (OnlineClient.isActive()) {
        handleOnlineCardClick(cardInstanceId);
        return;
    }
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
        resolveFavorTargetOrOpenModal(player.id, null);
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

    Sound.play('play');

    const result = CardEffects.resolveCardEffect(card.type, player.id, targetId);

    if (result.requiresNopeResolution) {
        const resolver = () => {
            handleEffectUI(result, player.id);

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
                if (result.turnsGranted) {
                    TurnEngine.activateAttack(result.turnsGranted);
                }
                if (GameFlow && typeof GameFlow.handleTurnEnd === 'function') {
                    GameFlow.handleTurnEnd();
                }
            }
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

    if (effectResult.requiresUI) {
        return;
    }

    UIRenderer.forceRender();
}

function handleDrawClick() {
    if (OnlineClient.isActive()) {
        OnlineClient.drawCard();
        return;
    }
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

    UIRenderer.playEffect('draw', document.querySelector('.deck-pile'));
    Sound.play('draw');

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

    if (!state.players[v.player.id] || !state.players[v.player.id].isAlive) {
        if (GameFlow && typeof GameFlow.handlePlayerDeath === 'function') {
            GameFlow.handlePlayerDeath(v.player.id);
        }
        return;
    }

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

    handleDrawClick();
}

function handleTargetSelect(targetPlayerId) {
    if (OnlineClient.isActive()) {
        const modalData = GameState.getState().modalData || {};
        const comboStage = modalData.comboStage;
        const favorCardId = modalData.cardInstanceId;
        const favorTarget = modalData.favorTarget;

        GameState.setState({activeModal: null, modalData: {}});

        if (comboStage) {
            OnlineClient.targetSelect(targetPlayerId);
            return;
        }
        if (favorTarget && favorCardId) {
            OnlineClient.playCard(favorCardId, targetPlayerId);
            return;
        }
        debug('[Events] No online target selection is open');
        return;
    }
    const state = GameState.getState();
    const modalData = state.modalData || {};
    const playerId = modalData.playerId;
    const comboInfo = modalData.comboInfo;
    const comboStage = modalData.comboStage;

    GameState.setState({activeModal: null, modalData: {}});

    if (comboStage && !comboInfo) {
        debug('[Events] Combo target selected without combo data');
        return;
    }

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

    if (!modalData.favorTarget) {
        debug('[Events] Target selected without a favor or combo action');
        return;
    }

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
            if (favorTarget && favorTarget.isAI) {
                const chosenId = AI.aiChooseFavorCard(targetPlayerId);
                if (chosenId) {
                    const giveCard = favorTarget.hand.find(function (c) {
                        return c.instanceId === chosenId;
                    });
                    if (giveCard) {
                        GameState.setState({
                            lastStolenCardId: giveCard.instanceId,
                            lastStolenFromPlayerId: targetPlayerId,
                            lastStolenFromDiscard: false
                        });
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
                Sound.play('favor');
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
    if (OnlineClient.isActive()) {
        OnlineClient.favorGive(cardInstanceId);
        return;
    }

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

    GameState.setState({
        lastStolenCardId: card.instanceId,
        lastStolenFromPlayerId: targetPlayerId,
        lastStolenFromDiscard: false
    });
    Player.removeCardFromHand(targetPlayerId, cardInstanceId);
    Player.addCardToHand(requesterId, card);
    Sound.play('favor');

    GameState.setState({activeModal: null, modalData: {}});

    GameState.logAction({
        type: 'FAVER_GIVEN',
        playerId: targetPlayerId,
        description: targetPlayer.name + ' gave a card to ' + state.players[requesterId].name
    });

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
    if (OnlineClient.isActive()) {
        OnlineClient.respondNope(wantNope);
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
            const noped = Nope.playNope(playerId);
            if (noped) {
                UIRenderer.playEffect('nope', document.querySelector('#discard-pile'));
                Sound.play('nope');
            }
        } else {
            Nope.closeNopeWindow();
        }
    } else {
        Nope.closeNopeWindow();
    }
}

function handleDefusePlace() {
    if (OnlineClient.isActive()) {
        OnlineClient.placeDefuse(UIRenderer.getDefusePosition());
        return;
    }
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

    UIRenderer.playEffect('defuse', document.getElementById('player-hand'));
    Sound.play('defuse');

    GameState.logAction({
        type: 'DEFUSED',
        playerId: playerId,
        description: player.name + ' defused the Exploding Kitten'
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
    if (OnlineClient.isActive()) {
        if (selectedComboCards.length < 2) {
            debug('[Events] Need at least 2 cards for combo');
            return;
        }
        const cardInstanceIds = selectedComboCards.slice();
        selectedComboCards = [];
        GameState.setState({activeModal: null, modalData: {}});
        OnlineClient.comboSubmit(cardInstanceIds);
        return;
    }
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
            resolveFavorTargetOrOpenModal(player.id, {
                comboInfo: comboInfo,
                comboStage: 'three-kind-target'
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
            resolveFavorTargetOrOpenModal(player.id, {
                comboInfo: comboInfo,
                comboStage: 'two-of-a-kind-target'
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
    if (OnlineClient.isActive()) {
        const namedType = UIRenderer.getSelectedCardName();
        GameState.setState({activeModal: null, modalData: {}});
        OnlineClient.threeKindName(namedType);
        return;
    }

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
    if (OnlineClient.isActive()) {
        OnlineClient.discardPick(cardInstanceId);
        return;
    }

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
    if (OnlineClient.isActive()) {
        // Online: ask the server to return the room to its lobby. The lobby
        // broadcast then sends every client back to the setup screen.
        OnlineClient.playAgain();
        return;
    }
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

    const comboHint = document.getElementById('combo-hint');
    if (comboHint) {
        comboHint.addEventListener('click', toggleComboHighlight);
        // mousemove, not mouseenter: when the footer reflows under a
        // stationary cursor (e.g. right after Start), the glow must stay off
        // until the player actually moves over the hint.
        comboHint.addEventListener('mousemove', function () {
            previewComboHighlight(true);
        });
        comboHint.addEventListener('mouseleave', function () {
            previewComboHighlight(false);
        });
    }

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

export {Events, getFavorTargetDecision};
