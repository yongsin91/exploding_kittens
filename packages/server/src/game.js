// Game director — the server-side orchestration of a game session.
//
// All RULES live in @ek/game-core (deck, effects, combos, turn engine) —
// this module only sequences core calls, the same orchestration the client
// performs locally in 12-events/13-flow for AI/hot-seat play:
//
//   play-card:  validate → remove from hand → discard → resolveCardEffect
//               → (M2: nope windows auto-resolve immediately)
//   draw:      TurnEngine.drawCard → defuse placement or death or turn end
//   defuse:    placeExplodingKitten → discard defuse → turn end
//   turn end:  win check → attack bookkeeping → next player's turn
//
// Every exported intent handler returns {error} on rejection or null on
// success (views are broadcast by index.js after each accepted intent).

import {GAME_CONFIG, Deck, GameState, Player, TurnEngine, CardEffects} from '@ek/game-core';

function startGame(room) {
    GameState.reset();

    const players = room.players.map((p, i) => {
        const core = Player.createPlayer(i, p.name, false);
        p.playerId = i;
        return core;
    });

    // Deal sequence identical to 13-flow.initGame (minus AI/hot-seat hooks).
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

// M2: online nope windows arrive in M3 — effects that require nope
// resolution resolve immediately, as if every eligible player declined.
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

const M2_UNSUPPORTED = {
    favor: 'Favor arrives in M3.',
    nope: 'Online nope windows arrive in M3.',
    tacocat: 'Cat combos arrive in M3.',
    cattermelon: 'Cat combos arrive in M3.',
    hairy_potato_cat: 'Cat combos arrive in M3.',
    beard_cat: 'Cat combos arrive in M3.',
    rainbow_cat: 'Cat combos arrive in M3.'
};

function playCard(playerId, cardInstanceId) {
    const v = validateActiveTurn(playerId);
    if (v.error) return v;

    const card = v.player.hand.find((c) => c.instanceId === cardInstanceId);
    if (!card) {
        return {error: 'Card is not in your hand.'};
    }
    if (M2_UNSUPPORTED[card.type]) {
        return {error: M2_UNSUPPORTED[card.type]};
    }

    Player.removeCardFromHand(playerId, cardInstanceId);
    GameState.mutate(function (state) {
        state.discardPile.push(card);
        state.lastPlayedCardId = card.instanceId;
        state.cardsPlayed.push(cardInstanceId);
    });

    const result = CardEffects.resolveCardEffect(card.type, playerId, null);
    if (!result.success) {
        return {error: result.error};
    }

    // M2: no nope window — resolve immediately.
    resolveEffectPost(result, {...card, playerId});

    return null;
}

function drawCard(playerId) {
    const v = validateActiveTurn(playerId);
    if (v.error) return v;

    const result = TurnEngine.drawCard(playerId);
    if (!result.success) {
        return {error: result.error};
    }

    const state = GameState.getState();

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
    room.phase = 'lobby';
    GameState.reset();
}

export {startGame, playCard, drawCard, placeDefuse, dismissPeek, getState, gameOver, backToLobby};
