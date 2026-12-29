// Game director — the server-side orchestration of a game session.
//
// All RULES live in @ek/game-core (deck, effects, combos, turn engine) —
// this module only sequences core calls, the same orchestration the client
// performs locally in 12-events/13-flow for AI play:
//
//   play-card:  validate → remove from hand → discard → resolveCardEffect
//               → nope window (server-armed expiry) → resolver
//   draw:      TurnEngine.drawCard → defuse placement or death or turn end
//   defuse:    placeExplodingKitten → discard defuse → turn end
//   turn end:  win check → attack bookkeeping → next player's turn
//
// Every exported intent handler returns {error} on rejection or null on
// success (views are broadcast by index.js after each accepted intent).

import {
    CARD_TYPES,
    GAME_CONFIG,
    Combo,
    Deck,
    GameState,
    Nope,
    Player,
    TurnEngine,
    CardEffects
} from '@ek/game-core';
import * as NopeWindow from './nope-window.js';

// M3-B: a target-dependent combo (two-/three-of-a-kind) is stashed here
// between the nope window closing and the target/name pick. One game per
// process — same singleton convention as core's GameState.
let pendingCombo = null;

function startGame(room) {
    NopeWindow.abort();
    pendingCombo = null;
    GameState.reset();

    const players = room.players.map((p, i) => {
        const core = Player.createPlayer(i, p.name, !!p.isAI);
        p.playerId = i;
        return core;
    });

    // Deal sequence identical to 13-flow.initGame (minus AI hooks).
    let deck = Deck.createDeck(players.length);
    const ekResult = Deck.removeExplodingKittens(deck);
    deck = ekResult.cleanDeck;
    const defuseResult = Deck.removeDefuses(deck);
    deck = defuseResult.cleanDeck;
    deck = Deck.shuffle(deck);

    const firstPlayerIndex = Math.floor(Math.random() * players.length);

    GameState.setState({
        players,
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

    for (let p = 0; p < players.length; p++) {
        for (let c = 0; c < GAME_CONFIG.STARTING_HAND_SIZE - 1; c++) {
            if (deck.length > 0) Player.addCardToHand(p, deck.pop());
        }
        if (defuseResult.removedDefuses.length > 0) {
            Player.addCardToHand(p, defuseResult.removedDefuses.pop());
        }
    }

    deck = deck.concat(ekResult.removedKittens);
    const remainingDefuses = defuseResult.removedDefuses;
    const maxExtraDefuses = players.length <= 3 ? 2 : remainingDefuses.length;
    deck = deck.concat(remainingDefuses.slice(0, maxExtraDefuses));
    deck = Deck.shuffle(deck);
    GameState.setState({drawPile: deck});

    GameState.logAction({
        type: 'GAME_START',
        description: 'Game started with ' + players.length + ' players'
    });

    TurnEngine.startTurn(firstPlayerIndex);

    room.phase = 'active';
}

// --- Intent validation (the anti-cheat layer) -----------------------------
//
// Clients send *intents*, never state. Every intent is checked against the
// authoritative state before anything mutates. A hacked client can ask for
// anything but only receives what the rules allow.

function validateActiveTurn(playerId, {phase = 'action'} = {}) {
    const state = GameState.getState();

    if (state.gamePhase !== 'active') {
        return {error: 'Game is not active.'};
    }
    if (state.currentPlayerIndex !== playerId) {
        return {error: 'Not your turn.'};
    }
    const player = Player.getPlayerById(playerId);
    if (!player || !player.isAlive) {
        return {error: 'Player is not in the game.'};
    }
    if (state.turnPhase !== phase) {
        return {error: `Wrong phase (expected ${phase}).`};
    }
    return {player};
}

// --- Turn lifecycle (13-flow equivalents) ---------------------------------

function checkWinCondition() {
    const alive = Player.getAlivePlayers();
    if (alive.length <= 1) {
        const winner = alive.length === 1 ? alive[0] : null;
        GameState.setState({gamePhase: 'game-over', activeModal: null, modalData: {}});
        GameState.logAction({
            type: 'GAME_OVER',
            description: winner ? winner.name + ' wins the game!' : 'Game over'
        });
        return true;
    }
    return false;
}

function handleTurnEnd() {
    if (checkWinCondition()) return;

    const nextIndex = Player.getNextAlivePlayerIndex();
    if (nextIndex === -1) {
        GameState.setState({gamePhase: 'game-over'});
        return;
    }

    const state = GameState.getState();
    if (state.attackTurnsRemaining > 1) {
        GameState.setState({attackTurnsRemaining: state.attackTurnsRemaining - 1});
        TurnEngine.startTurn(state.currentPlayerIndex);
        return;
    }
    if (state.attackTurnsRemaining > 0) {
        TurnEngine.deactivateAttack();
    }
    TurnEngine.startTurn(nextIndex);
}

function handlePlayerDeath(playerId) {
    const player = Player.getPlayerById(playerId);
    GameState.logAction({
        type: 'PLAYER_ELIMINATED',
        playerId,
        description: player.name + ' exploded and is eliminated!'
    });

    if (checkWinCondition()) return;

    const state = GameState.getState();
    if (state.currentPlayerIndex === playerId) {
        handleTurnEnd();
    }
}

// Runs only once the nope window closes without a cancellation (or inline
// for effects that do not require nope resolution).
function resolveEffectPost(result, card) {
    if (!result.success) return;

    if (result.effectType === 'shuffle') {
        CardEffects.executeShuffle();
    }

    if (card.type === 'see_the_future' && result.peekedCards) {
        // Peek modal is private: views redact modalData for other players.
        GameState.setState({
            activeModal: 'peek-modal',
            modalData: {playerId: card.playerId, peekedCards: result.peekedCards}
        });
    }

    if (card.type === 'skip') {
        handleTurnEnd();
    }

    if (card.type === 'attack' && result.turnsGranted) {
        TurnEngine.activateAttack(result.turnsGranted);
        handleTurnEnd();
    }
}

// --- Intents ----------------------------------------------------------------

function playCard(playerId, cardInstanceId, targetId = null) {
    const v = validateActiveTurn(playerId);
    if (v.error) return v;

    const card = v.player.hand.find((c) => c.instanceId === cardInstanceId);
    if (!card) {
        return {error: 'Card is not in your hand.'};
    }

    // Favor needs its target before the effect resolves so the action log
    // names the real player. A two-player game has exactly one opponent.
    let resolvedTargetId = null;
    if (card.type === 'favor') {
        const opponents = Player.getOtherAlivePlayers(playerId);
        if (targetId === null || targetId === undefined) {
            if (opponents.length !== 1) {
                return {error: 'Choose a target player.'};
            }
            targetId = opponents[0].id;
        }
        const target = Player.getPlayerById(targetId);
        if (!target || !target.isAlive) {
            return {error: 'Choose a valid target player.'};
        }
        if (target.id === playerId) {
            return {error: 'You cannot target yourself.'};
        }
        resolvedTargetId = target.id;
    }

    Player.removeCardFromHand(playerId, cardInstanceId);
    GameState.mutate(function (state) {
        state.discardPile.push(card);
        state.lastPlayedCardId = card.instanceId;
        state.cardsPlayed.push(cardInstanceId);
    });

    const result = CardEffects.resolveCardEffect(card.type, playerId, resolvedTargetId);
    if (!result.success) {
        return {error: result.error};
    }

    if (result.requiresNopeResolution) {
        const targetName =
            resolvedTargetId !== null ? Player.getPlayerById(resolvedTargetId).name : null;
        NopeWindow.open({
            type: 'play-card',
            cardType: card.type,
            playerId,
            targetId: resolvedTargetId,
            description:
                v.player.name +
                ' plays ' +
                (card.name || card.type) +
                (targetName ? ' on ' + targetName : ''),
            resolver: () => {
                if (card.type === 'favor') {
                    // The give modal is addressed to the giver (privacy rule).
                    GameState.setState({
                        activeModal: 'favor-give-modal',
                        modalData: {
                            playerId: resolvedTargetId,
                            targetPlayerId: resolvedTargetId,
                            requesterId: playerId
                        }
                    });
                } else {
                    resolveEffectPost(result, {...card, playerId});
                }
            }
        });
    } else {
        resolveEffectPost(result, {...card, playerId});
    }

    return null;
}

function favorGive(playerId, cardInstanceId) {
    const state = GameState.getState();
    const modalData = state.modalData || {};

    if (state.activeModal !== 'favor-give-modal') {
        return {error: 'No favor give is open.'};
    }
    if (modalData.playerId !== playerId) {
        return {error: 'This favor belongs to another player.'};
    }

    const targetPlayerId = modalData.targetPlayerId;
    const requesterId = modalData.requesterId;
    const target = Player.getPlayerById(targetPlayerId);
    const requester = Player.getPlayerById(requesterId);
    if (!target || !requester) {
        return {error: 'Invalid favor data.'};
    }

    const card = target.hand.find((c) => c.instanceId === cardInstanceId);
    if (!card) {
        return {error: 'Card is not in your hand.'};
    }

    GameState.setState({
        lastStolenCardId: card.instanceId,
        lastStolenFromPlayerId: targetPlayerId,
        lastStolenFromDiscard: false
    });
    Player.removeCardFromHand(targetPlayerId, cardInstanceId);
    Player.addCardToHand(requesterId, card);

    GameState.setState({activeModal: null, modalData: {}});
    GameState.logAction({
        type: 'FAVER_GIVEN',
        playerId: targetPlayerId,
        description: target.name + ' gave a card to ' + requester.name
    });

    // The favor player keeps their turn (local parity).
    return null;
}

// --- Cat combos -------------------------------------------------------------

function resolveComboPost(comboInfo, playerId) {
    const opponents = Player.getOtherAlivePlayers(playerId);

    if (comboInfo.comboType === 'two_of_a_kind') {
        if (opponents.length === 1) {
            const result = Combo.resolveCombo(comboInfo, playerId, opponents[0].id, null);
            if (!result.success) console.error('[combo]', result.error);
            return;
        }
        pendingCombo = {comboInfo};
        GameState.setState({
            activeModal: 'favor-target-modal',
            modalData: {
                playerId,
                comboInfo,
                comboStage: 'two-of-a-kind-target'
            }
        });
        return;
    }

    if (comboInfo.comboType === 'three_of_a_kind') {
        if (opponents.length === 1) {
            GameState.setState({
                activeModal: 'three-kind-modal',
                modalData: {
                    comboInfo,
                    playerId,
                    targetId: opponents[0].id
                }
            });
            return;
        }
        pendingCombo = {comboInfo};
        GameState.setState({
            activeModal: 'favor-target-modal',
            modalData: {
                playerId,
                comboInfo,
                comboStage: 'three-kind-target'
            }
        });
        return;
    }

    if (comboInfo.comboType === 'five_different') {
        const state = GameState.getState();
        pendingCombo = {comboInfo};
        GameState.setState({
            activeModal: 'discard-browser-modal',
            modalData: {
                comboInfo,
                playerId,
                discardPile: state.discardPile
            }
        });
    }
}

function comboSubmit(playerId, cardInstanceIds) {
    const v = validateActiveTurn(playerId);
    if (v.error) return v;

    const state = GameState.getState();
    if (state.activeModal) return {error: 'A modal is already open.'};
    if (state.nopeWindowActive || NopeWindow.isActive()) {
        return {error: 'A nope window is open.'};
    }
    if (!Array.isArray(cardInstanceIds) || cardInstanceIds.length < 2) {
        return {error: 'Select at least two cards.'};
    }

    const cards = cardInstanceIds.map((id) => v.player.hand.find((c) => c.instanceId === id));
    if (cards.some((c) => !c)) {
        return {error: 'Card is not in your hand.'};
    }

    const comboInfo = Combo.detectCombo(cards);
    if (!comboInfo) {
        return {error: 'Those cards do not form a combo.'};
    }

    const comboCardIds = comboInfo.cards.map((c) => c.instanceId);
    Combo.removeComboCards(playerId, comboCardIds);
    pendingCombo = null;

    const comboName = {
        two_of_a_kind: 'Two of a Kind',
        three_of_a_kind: 'Three of a Kind',
        five_different: 'Five Different'
    }[comboInfo.comboType];

    NopeWindow.open({
        type: 'combo',
        cardType: comboInfo.comboType,
        comboInfo,
        playerId,
        targetId: null,
        description: v.player.name + ' plays ' + comboName + ' combo',
        resolver: () => resolveComboPost(comboInfo, playerId)
    });

    return null;
}

function targetSelect(playerId, targetId) {
    const state = GameState.getState();
    const modalData = state.modalData || {};

    if (state.activeModal !== 'favor-target-modal') {
        return {error: 'No target selection is open.'};
    }
    if (modalData.playerId !== playerId) {
        return {error: 'This target selection belongs to another player.'};
    }
    const comboInfo = modalData.comboInfo || (pendingCombo && pendingCombo.comboInfo);
    if (!modalData.comboStage || !comboInfo) {
        return {error: 'No combo target selection is open.'};
    }

    const target = Player.getPlayerById(targetId);
    if (!target || !target.isAlive) {
        return {error: 'Choose a valid target player.'};
    }
    if (target.id === playerId) {
        return {error: 'You cannot target yourself.'};
    }

    if (modalData.comboStage === 'three-kind-target') {
        GameState.setState({
            activeModal: 'three-kind-modal',
            modalData: {
                comboInfo,
                playerId,
                targetId
            }
        });
        return null;
    }

    GameState.setState({activeModal: null, modalData: {}});
    const result = Combo.resolveCombo(comboInfo, playerId, targetId, null);
    if (!result.success) return {error: result.error};
    pendingCombo = null;
    return null;
}

function threeKindName(playerId, namedType) {
    const state = GameState.getState();
    const modalData = state.modalData || {};

    if (state.activeModal !== 'three-kind-modal') {
        return {error: 'No three-of-a-kind naming is open.'};
    }
    if (modalData.playerId !== playerId) {
        return {error: 'This naming selection belongs to another player.'};
    }
    if (!CARD_TYPES[namedType]) {
        return {error: 'Unknown card type.'};
    }
    const comboInfo = modalData.comboInfo || (pendingCombo && pendingCombo.comboInfo);
    if (!comboInfo) {
        return {error: 'No combo data is open.'};
    }

    GameState.setState({activeModal: null, modalData: {}});
    const result = Combo.resolveCombo(comboInfo, playerId, modalData.targetId, namedType);
    pendingCombo = null;
    if (!result.success) return {error: result.error};
    return null;
}

function discardPick(playerId, cardInstanceId) {
    const state = GameState.getState();
    const modalData = state.modalData || {};

    if (state.activeModal !== 'discard-browser-modal') {
        return {error: 'No discard selection is open.'};
    }
    if (modalData.playerId !== playerId) {
        return {error: 'This discard selection belongs to another player.'};
    }

    const result = Combo.pickFromDiscard(playerId, cardInstanceId);
    if (!result.success) return {error: result.error};

    GameState.setState({activeModal: null, modalData: {}});
    pendingCombo = null;
    return null;
}

function respondNope(playerId, wantNope) {
    if (!Nope.isNopeWindowActive()) return {error: 'No nope window open.'};

    if (wantNope) {
        if (!Nope.playNope(playerId)) return {error: 'You cannot Nope right now.'};
    } else {
        Nope.handleNopeResponse(false, playerId);
    }
    return null;
}

// --- E2E deal controls (registered only when EK_E2E=1) --------------------
//
// Online tests cannot control the shuffled deal. These helpers build fresh
// cards from CARD_TYPES and place them deterministically. They are still
// validated server-side and are never registered in production.

let e2eCardCounter = 0;

function e2eCard(type) {
    const def = CARD_TYPES[type];
    e2eCardCounter += 1;
    return {
        instanceId: 'e2e-' + type + '-' + e2eCardCounter,
        type,
        name: def.name,
        emoji: def.emoji,
        color: def.color,
        cornerIcon: def.cornerIcon
    };
}

function validPlayer(playerId) {
    return Number.isInteger(playerId) && Player.getPlayerById(playerId) !== null;
}

function e2eGive(playerId, type) {
    if (!validPlayer(playerId)) return {error: 'Invalid player id.'};
    if (!CARD_TYPES[type]) return {error: 'Unknown card type.'};
    Player.addCardToHand(playerId, e2eCard(type));
    return null;
}

function e2eClearHand(playerId) {
    if (!validPlayer(playerId)) return {error: 'Invalid player id.'};
    GameState.mutate((state) => {
        state.players[playerId].hand = [];
    });
    return null;
}

function e2eStackDeck(types) {
    if (!Array.isArray(types)) return {error: 'types must be an array.'};
    for (const type of types) {
        if (!CARD_TYPES[type]) return {error: 'Unknown card type: ' + type};
    }
    const cards = types.map((type) => e2eCard(type)).reverse();
    GameState.mutate((state) => {
        state.drawPile.push(...cards);
    });
    return null;
}

function drawCard(playerId) {
    const v = validateActiveTurn(playerId);
    if (v.error) return v;

    const result = TurnEngine.drawCard(playerId);
    if (!result.success) {
        return {error: result.error};
    }

    let state = GameState.getState();

    // Core leaves AI defuse placement to the controller. Open the same modal
    // humans get so ai-turn.js can drive placeDefuse through the validation
    // layer, then re-read the state before the turn-end checks.
    if (
        !state.activeModal &&
        result.card &&
        result.card.type === 'exploding_kitten' &&
        Player.getPlayerById(playerId).isAI
    ) {
        const defuseCard = Player.findCardInHand(playerId, 'defuse');
        if (defuseCard) {
            GameState.setState({
                turnPhase: 'defuse-placement',
                activeModal: 'defuse-modal',
                modalData: {
                    playerId,
                    ekCard: result.card,
                    defuseCard
                }
            });
        }
        state = GameState.getState();
    }

    // Defuse placement pending — the player must now choose a position
    // (their view will show the defuse modal; turn continues afterwards).
    if (state.activeModal === 'defuse-modal') {
        return null;
    }

    if (!Player.getPlayerById(playerId).isAlive) {
        handlePlayerDeath(playerId);
        return null;
    }

    handleTurnEnd();
    return null;
}

function placeDefuse(playerId, position) {
    const v = validateActiveTurn(playerId, {phase: 'defuse-placement'});
    if (v.error) return v;

    const state = GameState.getState();
    const {ekCard} = state.modalData;
    if (!ekCard) {
        return {error: 'No Exploding Kitten to place.'};
    }

    const defuseCard = v.player.hand.find((c) => c.type === 'defuse');
    if (!defuseCard) {
        return {error: 'No Defuse in hand.'};
    }

    Player.removeCardFromHand(playerId, defuseCard.instanceId);
    GameState.mutate(function (s) {
        s.discardPile.push(defuseCard);
    });
    TurnEngine.placeExplodingKitten(ekCard, position);

    GameState.setState({activeModal: null, modalData: {}, turnPhase: 'action'});
    GameState.logAction({
        type: 'DEFUSED',
        playerId,
        description: v.player.name + ' defused the Exploding Kitten'
    });

    handleTurnEnd();
    return null;
}

function dismissPeek(playerId) {
    const state = GameState.getState();
    if (state.activeModal !== 'peek-modal') return {error: 'No peek modal open.'};
    if ((state.modalData || {}).playerId !== playerId) {
        return {error: 'This peek belongs to another player.'};
    }
    GameState.setState({activeModal: null, modalData: {}});
    return null;
}

function getState() {
    return GameState.getState();
}

function gameOver() {
    return GameState.getState().gamePhase === 'game-over';
}

function backToLobby(room) {
    NopeWindow.abort();
    pendingCombo = null;
    room.phase = 'lobby';
    GameState.reset();
}

export {
    startGame,
    playCard,
    drawCard,
    placeDefuse,
    dismissPeek,
    respondNope,
    favorGive,
    comboSubmit,
    targetSelect,
    threeKindName,
    discardPick,
    e2eGive,
    e2eClearHand,
    e2eStackDeck,
    getState,
    gameOver,
    backToLobby
};
