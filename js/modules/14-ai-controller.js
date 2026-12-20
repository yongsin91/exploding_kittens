// Module 14 — AI Controller (overview: TECHNICAL.md § Module 14)

import {debug} from './01-constants.js';
import {GameState} from './03-game-state.js';
import {Player} from './04-player.js';
import {TurnEngine} from './05-turn-engine.js';
import {CardEffects} from './06-card-effects.js';
import {Combo} from './07-combo.js';
import {Nope} from './08-nope.js';
import {AI} from './09-ai.js';
import {UIRenderer} from './10-ui-renderer.js';
import {GameFlow} from './13-flow.js';

debug('[Module 14: AI Turn Controller] Loading...');

const MAX_PLAYS_PER_TURN = 3;
const AI_TURN_DELAY_MS = 1500;

function handleAITurn(playerId) {
    setTimeout(function () {
        const state = GameState.getState();
        if (state.currentPlayerIndex !== playerId) return;
        if (state.gamePhase !== 'active') return;

        const player = state.players[playerId];
        if (!player || !player.isAlive) {
            GameFlow.handleTurnEnd();
            return;
        }

        const decision = AI.aiTakeTurn(playerId);

        if (decision.action === 'play') {
            executeAIPlay(playerId, decision);
        } else {
            executeAIDraw(playerId);
        }
    }, AI_TURN_DELAY_MS);
}

function executeAIPlay(playerId, decision) {
    const state = GameState.getState();
    const player = state.players[playerId];

    let nopeWindowOpened = false;

    if (decision.combo) {
        nopeWindowOpened = executeAICombo(playerId, decision, player);
    } else {
        nopeWindowOpened = executeAISingleCard(playerId, decision, player);
    }

    // Only schedule next action if no nope window was opened
    // (the nope window's onComplete callback handles scheduling)
    if (!nopeWindowOpened) {
        scheduleNextAIAction(playerId);
    }
}

function executeAICombo(playerId, decision, player) {
    const cards = decision.comboCards
        .map(function (id) {
            return player.hand.find(function (c) {
                return c.instanceId === id;
            });
        })
        .filter(Boolean);

    const comboInfo = Combo.detectCombo(cards);
    if (!comboInfo) return false;

    Combo.removeComboCards(playerId, decision.comboCards);
    GameState.mutate(function (s) {
        s.cardsPlayed.push('combo:' + comboInfo.comboType);
    });

    // DEFER combo resolution to the nope resolver callback.
    // Previously, Combo.resolveCombo() was called here — stealing the card
    // BEFORE the nope window opened. If noped, the stolen card was never
    // returned. Now the steal only happens if the action proceeds (not
    // noped). (Issue #71, Bug 4.)
    if (Nope) {
        Nope.openNopeWindow({
            type: 'combo',
            cardType: comboInfo.comboType,
            comboInfo: comboInfo,
            playerId: playerId,
            targetId: decision.targetId,
            description: player.name + ' plays ' + comboInfo.comboType,
            resolver: function () {
                const result = Combo.resolveCombo(
                    comboInfo,
                    playerId,
                    decision.targetId,
                    decision.namedCard
                );
                debug('[AIController] AI combo result:', result);
                UIRenderer.forceRender();
            },
            onComplete: function () {
                scheduleNextAIAction(playerId);
            }
        });
        return true;
    }

    const result = Combo.resolveCombo(comboInfo, playerId, decision.targetId, decision.namedCard);
    debug('[AIController] AI combo result:', result);
    return false;
}

function executeAISingleCard(playerId, decision, player) {
    const card = player.hand.find(function (c) {
        return c.instanceId === decision.cardInstanceId;
    });
    if (!card) return false;

    Player.removeCardFromHand(playerId, decision.cardInstanceId);
    GameState.mutate(function (s) {
        s.discardPile.push(card);
        s.cardsPlayed.push(card.instanceId);
    });

    const effectResult = CardEffects.resolveCardEffect(
        decision.cardType,
        playerId,
        decision.targetId
    );
    debug('[AIController] AI card effect:', effectResult);

    if (effectResult.requiresNopeResolution && Nope) {
        Nope.openNopeWindow({
            type: 'play-card',
            cardType: card.type,
            playerId: playerId,
            targetId: decision.targetId,
            description: player.name + ' plays ' + (card.name || card.type),
            resolver: function () {
                GameFlow.handleEffectPost(effectResult, playerId);

                // Favor: prompt the target (human) to choose a card to give.
                // The AI's turn resumes after the human picks a card
                // (see Events.handleFavorGive).
                if (
                    card.type === 'favor' &&
                    decision.targetId !== null &&
                    decision.targetId !== undefined
                ) {
                    const favorState = GameState.getState();
                    const favorTarget = favorState.players[decision.targetId];
                    if (favorTarget && favorTarget.isHuman) {
                        GameState.setState({
                            activeModal: 'favor-give-modal',
                            modalData: {targetPlayerId: decision.targetId, requesterId: playerId}
                        });
                    }
                    return;
                }

                if (card.type === 'skip' || card.type === 'attack') {
                    // Activate attack only after nope resolves (Issue #71, Bug 3)
                    if (card.type === 'attack' && effectResult.turnsGranted) {
                        TurnEngine.activateAttack(effectResult.turnsGranted);
                    }
                    GameFlow.handleTurnEnd();
                }
            },
            onComplete: function (nopeResult) {
                const currentState = GameState.getState();
                if (currentState.gamePhase !== 'active') return;

                if (nopeResult.cancelled) {
                    scheduleNextAIAction(playerId);
                    return;
                }
                // If the favor-give modal is open (waiting for the human to
                // give a card), do not schedule the next AI action —
                // Events.handleFavorGive resumes the AI turn once the human
                // picks a card.
                if (currentState.activeModal === 'favor-give-modal') {
                    return;
                }
                if (card.type !== 'skip' && card.type !== 'attack') {
                    scheduleNextAIAction(playerId);
                }
            }
        });
        return true;
    } else {
        GameFlow.handleEffectPost(effectResult, playerId);

        if (card.type === 'skip' || card.type === 'attack') {
            GameFlow.handleTurnEnd();
        }
        return false;
    }
}

function scheduleNextAIAction(playerId) {
    setTimeout(function () {
        const state = GameState.getState();
        if (state.gamePhase !== 'active') return;
        if (state.currentPlayerIndex !== playerId) return;

        const playsThisTurn = state.cardsPlayed ? state.cardsPlayed.length : 0;
        if (playsThisTurn >= MAX_PLAYS_PER_TURN) {
            executeAIDraw(playerId);
            return;
        }

        const player = state.players[playerId];
        if (!player || !player.isAlive) {
            GameFlow.handleTurnEnd();
            return;
        }

        const decision = AI.aiTakeTurn(playerId);
        if (decision.action === 'play') {
            executeAIPlay(playerId, decision);
        } else {
            executeAIDraw(playerId);
        }
    }, AI_TURN_DELAY_MS);
}

function executeAIDraw(playerId) {
    const result = TurnEngine.drawCard(playerId);
    if (!result.success) {
        debug('[AIController] AI draw failed:', result.error);
        GameFlow.handleTurnEnd();
        return;
    }

    // Drawing a card invalidates all AI See-the-Future memories (Issue #71, Bug 5)
    if (GameFlow && typeof GameFlow.clearAllAIPeekMemory === 'function') {
        GameFlow.clearAllAIPeekMemory();
    }

    if (result.card && result.card.type === 'exploding_kitten') {
        const state = GameState.getState();
        const player = state.players[playerId];
        const hasDefuse = player.hand.some(function (c) {
            return c.type === 'defuse';
        });

        if (hasDefuse) {
            const defuseCard = player.hand.find(function (c) {
                return c.type === 'defuse';
            });
            Player.removeCardFromHand(playerId, defuseCard.instanceId);
            GameState.mutate(function (s) {
                s.discardPile.push(defuseCard);
            });

            const position = AI.aiChooseDefusePosition(state.drawPile.length);
            TurnEngine.placeExplodingKitten(result.card, position);

            GameState.logAction({
                type: 'DEFUSED',
                playerId: playerId,
                description: player.name + ' defused the Exploding Kitten'
            });

            GameFlow.handleTurnEnd();
        } else {
            Player.killPlayer(playerId);
            GameFlow.handlePlayerDeath(playerId);
        }
    } else {
        GameFlow.handleTurnEnd();
    }
}

const AIController = Object.freeze({
    handleAITurn: handleAITurn,
    executeAIPlay: executeAIPlay,
    executeAIDraw: executeAIDraw,
    scheduleNextAIAction: scheduleNextAIAction
});

export {AIController};
