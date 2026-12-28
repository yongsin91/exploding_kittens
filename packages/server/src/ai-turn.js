// AI turn executor — server-side replacement for a dropped human seat.
//
// The rules stay in @ek/game-core (including AI card choice and AI nope
// decisions). This module only schedules steps and routes each decision back
// through the validated intent handlers in game.js, so an AI seat can never
// do anything a human client could not.

import {AI, GameState, Player} from '@ek/game-core';
import * as Game from './game.js';
import * as NopeWindow from './nope-window.js';

const STEP_DELAY_MS = 800;

let pendingTimer = null;
let onChange = null; // set by index.js → broadcast + maybeStart again

const AI_MODALS = new Set([
    'defuse-modal',
    'peek-modal',
    'favor-give-modal',
    'three-kind-modal',
    'favor-target-modal',
    'discard-browser-modal'
]);

function setOnChange(fn) {
    onChange = fn;
}

function isAIPlayer(playerId) {
    const player = Player.getPlayerById(playerId);
    return !!(player && player.isAI);
}

function convertSeatToAI(seat) {
    if (!seat || typeof seat.playerId !== 'number') return;
    seat.isAI = true;
    seat.connected = true;
    seat.disconnectedAt = null;
    seat.socketId = null;
    seat.token = null;

    const player = Player.getPlayerById(seat.playerId);
    if (player) {
        player.isAI = true;
        player.isHuman = false;
    }

    GameState.logAction({
        type: 'AI_TAKEOVER',
        playerId: seat.playerId,
        description: seat.name + ' was replaced by an AI player'
    });
}

function pausedForDisconnect(room) {
    return room.players.some((p) => !p.isAI && !p.connected);
}

function canAct(room) {
    if (!room || room.phase !== 'active') return false;
    if (pausedForDisconnect(room)) return false;

    const state = Game.getState();
    if (state.gamePhase !== 'active') return false;
    if (state.nopeWindowActive || NopeWindow.isActive()) return false;

    if (state.activeModal) {
        if (!AI_MODALS.has(state.activeModal)) return false;
        return isAIPlayer((state.modalData || {}).playerId);
    }

    const current = state.players[state.currentPlayerIndex];
    return !!(current && current.isAI && current.isAlive);
}

function schedule(room) {
    pendingTimer = setTimeout(() => {
        pendingTimer = null;
        step(room);
    }, STEP_DELAY_MS);
}

function maybeStart(room) {
    if (pendingTimer) return;
    if (!canAct(room)) return;
    schedule(room);
}

function notify(room) {
    if (onChange) onChange(room);
    else maybeStart(room);
}

function rejected(room, playerId, rejection) {
    console.error('[ai-turn]', rejection && rejection.error);
    const state = Game.getState();
    if (!state.activeModal && state.currentPlayerIndex === playerId) {
        Game.drawCard(playerId);
    }
    notify(room);
}

function serviceModal(room, state) {
    const modalData = state.modalData || {};
    const playerId = modalData.playerId;
    let rejection = null;

    switch (state.activeModal) {
        case 'defuse-modal': {
            const position = AI.aiChooseDefusePosition(state.drawPile.length);
            rejection = Game.placeDefuse(playerId, position);
            break;
        }
        case 'peek-modal':
            rejection = Game.dismissPeek(playerId);
            break;
        case 'favor-give-modal': {
            const cardInstanceId = AI.aiChooseFavorCard(playerId);
            if (!cardInstanceId) return;
            rejection = Game.favorGive(playerId, cardInstanceId);
            break;
        }
        case 'three-kind-modal': {
            const namedType = AI.aiNameCardForThreeOfKind(playerId);
            rejection = Game.threeKindName(playerId, namedType);
            break;
        }
        case 'favor-target-modal': {
            if (!modalData.comboStage) return;
            const target = Player.getOtherAlivePlayers(playerId)[0];
            if (!target) return;
            rejection = Game.targetSelect(playerId, target.id);
            break;
        }
        case 'discard-browser-modal': {
            const pile = modalData.discardPile || state.discardPile;
            const card = pile[pile.length - 1];
            if (!card) return;
            rejection = Game.discardPick(playerId, card.instanceId);
            break;
        }
        default:
            return;
    }

    if (rejection) {
        rejected(room, playerId, rejection);
        return;
    }
    notify(room);
}

function takeTurn(room, state) {
    const playerId = state.currentPlayerIndex;
    const decision = AI.aiTakeTurn(playerId);

    let rejection;
    if (decision.action === 'play' && decision.combo) {
        rejection = Game.comboSubmit(playerId, decision.comboCards);
    } else if (decision.action === 'play') {
        rejection = Game.playCard(
            playerId,
            decision.cardInstanceId,
            decision.targetId !== undefined ? decision.targetId : null
        );
    } else {
        rejection = Game.drawCard(playerId);
    }

    if (rejection) {
        rejected(room, playerId, rejection);
        return;
    }
    notify(room);
}

function step(room) {
    if (!canAct(room)) return;
    const state = Game.getState();
    if (state.activeModal) serviceModal(room, state);
    else takeTurn(room, state);
}

function abort() {
    if (pendingTimer) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
    }
}

export {setOnChange, maybeStart, convertSeatToAI, abort};
