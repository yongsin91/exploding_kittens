// Module 13 — Game Flow (overview: TECHNICAL.md § Module 13)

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
import {Sound} from './16-sound.js';

debug('[Module 13: Game Flow Controller] Loading...');

let gameConfig = null;
let isInitialized = false;

function initGame(config) {
    debug('[GameFlow] Initializing game with config:', JSON.stringify(config));

    gameConfig = config;

    GameState.reset();

    if (config.gameMode === 'ai' && AI) {
        AI.setDifficulty(config.aiDifficulty || 'medium');
    }

    if (HotSeat) {
        HotSeat.setHotSeatMode(config.gameMode === 'hotseat');
    }

    const players = [];
    for (let i = 0; i < config.playerCount; i++) {
        const isAI = config.gameMode === 'ai' && i > 0;
        const name = config.playerNames[i] || (isAI ? 'AI-' + i : 'Player ' + (i + 1));
        players.push(Player.createPlayer(i, name, isAI));
    }

    let deck = Deck.createDeck(config.playerCount);

    const ekResult = Deck.removeExplodingKittens(deck);
    deck = ekResult.cleanDeck;
    const defuseResult = Deck.removeDefuses(deck);
    deck = defuseResult.cleanDeck;

    deck = Deck.shuffle(deck);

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

    for (let p = 0; p < players.length; p++) {
        for (let c = 0; c < GAME_CONFIG.STARTING_HAND_SIZE - 1; c++) {
            if (deck.length > 0) {
                Player.addCardToHand(p, deck.pop());
            }
        }
        if (defuseResult.removedDefuses.length > 0) {
            Player.addCardToHand(p, defuseResult.removedDefuses.pop());
        }
    }

    deck = deck.concat(ekResult.removedKittens);

    const remainingDefuses = defuseResult.removedDefuses;
    const maxExtraDefuses = config.playerCount <= 3 ? 2 : remainingDefuses.length;
    deck = deck.concat(remainingDefuses.slice(0, maxExtraDefuses));

    deck = Deck.shuffle(deck);

    GameState.setState({drawPile: deck});

    GameState.logAction({
        type: 'GAME_START',
        description: 'Game started with ' + config.playerCount + ' players'
    });

    if (window.GameApp) {
        window.GameApp.showScreen('game-screen');
    }

    if (UIRenderer) {
        UIRenderer.init();
    }
    if (Events && !isInitialized) {
        Events.init();
        isInitialized = true;
    }

    startTurn(firstPlayerIndex);

    debug('[GameFlow] Game initialized successfully');
}

function startTurn(playerId) {
    const state = GameState.getState();
    const player = state.players[playerId];

    if (!player || !player.isAlive) {
        handleTurnEnd();
        return;
    }

    GameState.setState({currentPlayerIndex: playerId});
    TurnEngine.startTurn(playerId);

    if (HotSeat && HotSeat.isHotSeatMode()) {
        HotSeat.onTurnStart(playerId);
    }

    if (player.isAI && AIController) {
        AIController.handleAITurn(playerId);
    }
}

function handleTurnEnd() {
    if (checkWinCondition()) {
        return;
    }

    const nextIndex = Player.getNextAlivePlayerIndex();
    if (nextIndex === -1) {
        debug('[GameFlow] No alive players found');
        endGame(null);
        return;
    }

    const state = GameState.getState();
    if (state.attackTurnsRemaining > 1) {
        GameState.setState({
            attackTurnsRemaining: state.attackTurnsRemaining - 1
        });
        startTurn(state.currentPlayerIndex);
        return;
    }

    if (state.attackTurnsRemaining > 0) {
        TurnEngine.deactivateAttack();
    }

    startTurn(nextIndex);
}

function checkWinCondition() {
    const alivePlayers = Player.getAlivePlayers();
    if (alivePlayers.length <= 1) {
        const winner = alivePlayers.length === 1 ? alivePlayers[0] : null;
        endGame(winner);
        return true;
    }
    return false;
}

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

function handlePlayerDeath(playerId) {
    const state = GameState.getState();
    const player = state.players[playerId];

    UIRenderer.playEffect('explosion', document.querySelector('#discard-pile'));
    Sound.play('explode');

    GameState.logAction({
        type: 'PLAYER_ELIMINATED',
        playerId: playerId,
        description: player.name + ' exploded and is eliminated!'
    });

    if (player.isHuman) {
        Sound.play('lose');
    }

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

function handleEffectPost(effectResult, playerId) {
    if (!effectResult || !effectResult.success) return;

    if (effectResult.effectType === 'shuffle') {
        CardEffects.executeShuffle();
        UIRenderer.playEffect('shuffle', document.querySelector('.deck-pile'));
        Sound.play('shuffle');
        clearAllAIPeekMemory();
    }

    if (effectResult.effectType === 'see_the_future' && AI) {
        const state = GameState.getState();
        const peekedCards = state.drawPile.slice(-3).reverse();
        AI.rememberPeekedCards(playerId, peekedCards);
    }
}

function clearAllAIPeekMemory() {
    if (!AI) return;
    const alivePlayers = Player.getAlivePlayers();
    alivePlayers.forEach(function (p) {
        if (p.isAI) AI.clearPeekMemory(p.id);
    });
}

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

function handleHotSeatTransition(playerId) {
    if (HotSeat && HotSeat.isHotSeatMode()) {
        HotSeat.onTurnStart(playerId);
    }
}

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
