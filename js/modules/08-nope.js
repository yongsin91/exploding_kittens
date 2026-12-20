// Module 8 — Nope (overview: TECHNICAL.md § Module 8)

import {GAME_CONFIG, debug} from './01-constants.js';
import {GameState} from './03-game-state.js';
import {Player} from './04-player.js';
import {TurnEngine} from './05-turn-engine.js';
import {AI} from './09-ai.js';
import {HotSeat} from './11-hotseat.js';

debug('[Module 8: Nope / Counter-Play System] Loading...');

let pendingAction = null;

let nopeStack = [];

let autoCloseTimeout = null;

let windowExpiryTimeout = null;

let countdownInterval = null;

function openNopeWindow(action) {
    if (!action || typeof action.resolver !== 'function') {
        console.error('[Module 8] openNopeWindow: action with resolver function required');
        return false;
    }

    if (!Number.isInteger(action.playerId)) {
        console.error('[Module 8] openNopeWindow: playerId must be an integer');
        return false;
    }

    try {
        pendingAction = {
            type: action.type || 'card',
            cardType: action.cardType || null,
            comboInfo: action.comboInfo || null,
            cards: action.cards || [],
            playerId: action.playerId,
            targetId: action.targetId !== undefined ? action.targetId : null,
            namedCard: action.namedCard || null,
            resolver: action.resolver,
            onComplete: action.onComplete || null,
            description: action.description || 'An action was played'
        };

        nopeStack = [];

        const eligible = getEligibleNopePlayers();
        if (eligible.length === 0) {
            try {
                action.resolver();
            } catch (resolverError) {
                console.error(
                    '[Module 8] openNopeWindow: resolver error when skipping:',
                    resolverError
                );
            }
            if (action.onComplete) {
                try {
                    action.onComplete({
                        cancelled: false,
                        executed: true,
                        nopeCount: 0,
                        action: pendingAction.description
                    });
                } catch (onCompleteError) {
                    console.error('[Module 8] openNopeWindow: onComplete error:', onCompleteError);
                }
            }
            pendingAction = null;
            return true;
        }

        const cardForWindow =
            action.cards && action.cards.length > 0
                ? action.cards[0]
                : {
                      type: action.cardType || 'combo',
                      emoji: '🃏',
                      name: action.description || 'Action'
                  };

        TurnEngine.openNopeWindow(cardForWindow);
        TurnEngine.setTurnPhase('nope-window');

        GameState.setState({
            activeModal: 'nope-modal',
            modalData: {
                pendingAction: {
                    type: pendingAction.type,
                    description: pendingAction.description,
                    playerId: pendingAction.playerId,
                    targetId: pendingAction.targetId
                },
                nopeStack: [],
                eligiblePlayers: getEligibleNopePlayers()
            }
        });

        debug(`[Module 8] Nope window opened for: ${pendingAction.description}`);

        scheduleAINopeChecks();

        // Start hard window expiry timeout in AI mode.
        // After NOPE_WINDOW_DURATION_MS, auto-closes with "Let It Happen"
        // (action proceeds). In hot-seat mode, the HotSeat module manages
        // the nope window lifecycle via pass-screen flow.
        const alivePlayersExpiry = Player.getAlivePlayers();
        const hasAliveAIExpiry = alivePlayersExpiry.some(function (p) {
            return p.isAI;
        });
        if (hasAliveAIExpiry) {
            startNopeWindowExpiry();
        } else if (HotSeat && HotSeat.isHotSeatMode()) {
            // Hot-seat mode: HotSeat module drives the nope window by
            // iterating through players with pass-screen prompts.
            // (Issue #71, Bug 2 — previously never called.)
            HotSeat.onNopeWindow(action.playerId);
        }

        return true;
    } catch (error) {
        console.error('[Module 8] openNopeWindow error:', error);
        return false;
    }
}

function playNope(playerId) {
    if (!Number.isInteger(playerId)) {
        console.error('[Module 8] playNope: playerId must be an integer');
        return false;
    }

    if (!pendingAction) {
        debug('[Module 8] playNope: No pending action to nope');
        return false;
    }

    try {
        const player = Player.getPlayerById(playerId);

        if (!player) {
            debug(`[Module 8] playNope: Player ${playerId} not found`);
            return false;
        }

        if (!player.isAlive) {
            debug(`[Module 8] playNope: Player ${playerId} is not alive`);
            return false;
        }

        const lastNope = nopeStack[nopeStack.length - 1];
        if (lastNope && lastNope.playerId === playerId) {
            debug(`[Module 8] playNope: ${player.name} cannot nope their own nope`);
            return false;
        }

        if (nopeStack.length === 0 && playerId === pendingAction.playerId) {
            debug(`[Module 8] playNope: ${player.name} cannot nope their own action`);
            return false;
        }

        const nopeCard = Player.findCardInHand(playerId, 'nope');
        if (!nopeCard) {
            debug(`[Module 8] playNope: ${player.name} has no Nope card`);
            return false;
        }

        const removedCard = Player.removeCardFromHand(playerId, nopeCard.instanceId);
        if (!removedCard) {
            console.error(`[Module 8] playNope: Failed to remove Nope card from ${player.name}`);
            return false;
        }

        nopeStack.push({
            playerId,
            playerName: player.name,
            cardInstanceId: removedCard.instanceId,
            card: removedCard
        });

        const statePlayer = Player.getPlayerById(playerId);
        if (statePlayer) {
            GameState.mutate(function (state) {
                const p = state.players[playerId];
                if (p) {
                    p.stats.nopesPlayed = (p.stats.nopesPlayed || 0) + 1;
                }
            });
        }

        const nopeCount = nopeStack.length;
        const actionWord = nopeCount % 2 === 1 ? 'NOPE!' : 'YUP!';
        GameState.logAction({
            type: 'NOPE_PLAYED',
            playerId,
            playerName: player.name,
            nopeCount,
            description: `${player.name} played Nope! (${nopeCount} ${nopeCount === 1 ? 'nope' : 'nopes'} → ${actionWord})`
        });

        GameState.setState({
            modalData: {
                pendingAction: {
                    type: pendingAction.type,
                    description: pendingAction.description,
                    playerId: pendingAction.playerId,
                    targetId: pendingAction.targetId
                },
                nopeStack: nopeStack.map((n) => ({
                    playerId: n.playerId,
                    playerName: n.playerName
                })),
                eligiblePlayers: getEligibleNopePlayers()
            }
        });

        debug(
            `[Module 8] ${player.name} played Nope! Stack: ${nopeStack.length} (${isActionNoped() ? 'CANCELLED' : 'PROCEEDS'})`
        );

        // No timeout reset — nope modal stays open for counter-noping
        scheduleAINopeChecks();

        if (windowExpiryTimeout) {
            startNopeWindowExpiry();
        }

        return true;
    } catch (error) {
        console.error('[Module 8] playNope error:', error);
        return false;
    }
}

function closeNopeWindow() {
    if (!pendingAction) {
        debug('[Module 8] closeNopeWindow: No pending action');
        return {cancelled: false, executed: false, error: 'No pending action'};
    }

    try {
        if (autoCloseTimeout) {
            clearTimeout(autoCloseTimeout);
            autoCloseTimeout = null;
        }

        clearNopeWindowExpiry();
        const noped = isActionNoped();
        const action = pendingAction;

        const stack = nopeStack.slice();
        GameState.mutate(function (state) {
            stack.forEach((nope) => {
                state.discardPile.push(nope.card);
            });

            if (action.cards && action.cards.length > 0) {
                action.cards.forEach((card) => {
                    state.discardPile.push(card);
                });
            }
        });

        TurnEngine.closeNopeWindow();

        GameState.setState({
            activeModal: null,
            modalData: {}
        });

        TurnEngine.setTurnPhase('action');

        let result;

        if (noped) {
            debug(`[Module 8] Action CANCELLED by ${stack.length} nope(s): ${action.description}`);

            GameState.logAction({
                type: 'NOPE_RESOLVED',
                result: 'cancelled',
                nopeCount: stack.length,
                description: `Action cancelled! (${stack.length} nope${stack.length === 1 ? '' : 's'})`
            });

            result = {
                cancelled: true,
                executed: false,
                nopeCount: stack.length,
                action: action.description
            };
        } else {
            debug(`[Module 8] Action PROCEEDS (${stack.length} nope(s)): ${action.description}`);

            GameState.logAction({
                type: 'NOPE_RESOLVED',
                result: 'executed',
                nopeCount: stack.length,
                description:
                    stack.length === 0
                        ? `No one noped — action proceeds: ${action.description}`
                        : `Action proceeds after ${stack.length} nope${stack.length === 1 ? '' : 's'} (even = yup!): ${action.description}`
            });

            try {
                action.resolver();
            } catch (resolverError) {
                console.error('[Module 8] Resolver callback error:', resolverError);
            }

            result = {
                cancelled: false,
                executed: true,
                nopeCount: stack.length,
                action: action.description
            };
        }

        pendingAction = null;
        nopeStack = [];

        if (action.onComplete) {
            try {
                action.onComplete(result);
            } catch (onCompleteError) {
                console.error('[Module 8] onComplete callback error:', onCompleteError);
            }
        }

        return result;
    } catch (error) {
        console.error('[Module 8] closeNopeWindow error:', error);
        return {cancelled: false, executed: false, error: error.message};
    }
}

function isActionNoped() {
    return nopeStack.length % 2 === 1;
}

function getNopeStack() {
    return nopeStack.map((n) => ({...n}));
}

function getPendingAction() {
    if (!pendingAction) return null;
    const {resolver, ...safe} = pendingAction;
    return safe;
}

function canPlayerNope(playerId) {
    if (!Number.isInteger(playerId) || !pendingAction) {
        return false;
    }

    const player = Player.getPlayerById(playerId);
    if (!player || !player.isAlive) {
        return false;
    }

    const hasNope = Player.findCardInHand(playerId, 'nope');
    if (!hasNope) {
        return false;
    }

    const lastNope = nopeStack[nopeStack.length - 1];
    if (lastNope && lastNope.playerId === playerId) {
        return false;
    }

    if (nopeStack.length === 0 && playerId === pendingAction.playerId) {
        return false;
    }

    return true;
}

function getEligibleNopePlayers() {
    if (!pendingAction) {
        return [];
    }

    const alivePlayers = Player.getAlivePlayers();
    return alivePlayers
        .filter((p) => canPlayerNope(p.id))
        .map((p) => ({id: p.id, name: p.name, isHuman: p.isHuman}));
}

function isNopeWindowActive() {
    return pendingAction !== null && TurnEngine.isNopeWindowActive();
}

function getNopeSummary() {
    return {
        hasPendingAction: pendingAction !== null,
        actionDescription: pendingAction ? pendingAction.description : null,
        actionType: pendingAction ? pendingAction.type : null,
        actionPlayerId: pendingAction ? pendingAction.playerId : null,
        nopeCount: nopeStack.length,
        isActionNoped: isActionNoped(),
        eligiblePlayers: getEligibleNopePlayers(),
        nopeStack: nopeStack.map((n) => ({
            playerId: n.playerId,
            playerName: n.playerName
        }))
    };
}

function scheduleAINopeChecks() {
    if (!pendingAction) {
        return;
    }

    // Guard: skip AI scheduling entirely if no alive AI players exist.
    // In hot-seat mode (all human players), the HotSeat module manages the
    // nope window lifecycle. Running AI scheduling here would set unnecessary
    // auto-close timeouts that can race with HotSeat's pass-screen flow.
    // (Issue #31)
    const alivePlayers = Player.getAlivePlayers();
    const hasAliveAI = alivePlayers.some(function (p) {
        return p.isAI;
    });
    if (!hasAliveAI) {
        return;
    }

    if (autoCloseTimeout) {
        clearTimeout(autoCloseTimeout);
    }

    const aiAvailable = typeof AI !== 'undefined' && typeof AI.getAINopeDecision === 'function';

    if (aiAvailable) {
        const eligibleAI = getEligibleNopePlayers().filter((p) => {
            const player = Player.getPlayerById(p.id);
            return player && player.isAI;
        });

        if (eligibleAI.length > 0) {
            autoCloseTimeout = setTimeout(() => {
                processAINopeDecisions();
            }, 1000);
        } else {
            const eligibleHumans = getEligibleNopePlayers().filter((p) => {
                const player = Player.getPlayerById(p.id);
                return player && !player.isAI;
            });

            if (eligibleHumans.length === 0) {
                autoCloseTimeout = setTimeout(() => {
                    if (pendingAction) {
                        closeNopeWindow();
                    }
                }, 500);
            }
            // If human players are eligible, wait for their input via UI
        }
    } else {
        autoCloseTimeout = setTimeout(() => {
            if (pendingAction) {
                const eligible = getEligibleNopePlayers();
                if (eligible.length === 0) {
                    closeNopeWindow();
                }
            }
        }, 2000);
    }
}

function processAINopeDecisions() {
    if (!pendingAction || typeof AI === 'undefined' || typeof AI.getAINopeDecision !== 'function') {
        return;
    }

    const eligibleAI = getEligibleNopePlayers().filter((p) => {
        const player = Player.getPlayerById(p.id);
        return player && player.isAI;
    });

    for (const eligible of eligibleAI) {
        const player = Player.getPlayerById(eligible.id);
        if (!player) continue;

        try {
            const shouldNope = AI.getAINopeDecision(player.id, {
                type: pendingAction.type,
                cardType: pendingAction.cardType,
                comboInfo: pendingAction.comboInfo,
                playerId: pendingAction.playerId,
                targetId: pendingAction.targetId,
                description: pendingAction.description,
                currentNopeCount: nopeStack.length
            });

            if (shouldNope) {
                debug(`[Module 8] AI ${player.name} decided to NOPE`);
                playNope(player.id);
                scheduleAINopeChecks();
                return;
            }
        } catch (error) {
            console.error(`[Module 8] AI nope decision error for ${player.name}:`, error);
        }
    }

    const eligibleHumans = getEligibleNopePlayers().filter((p) => {
        const player = Player.getPlayerById(p.id);
        return player && !player.isAI;
    });

    if (eligibleHumans.length === 0) {
        closeNopeWindow();
    }
    // If human players are eligible, wait for their input via UI
}

function startNopeWindowExpiry() {
    clearNopeWindowExpiry();

    const duration = GAME_CONFIG.NOPE_WINDOW_DURATION_MS;
    const startTime = Date.now();

    windowExpiryTimeout = setTimeout(function () {
        if (pendingAction) {
            debug('[Module 8] Nope window expired — auto-closing with Let It Happen');
            closeNopeWindow();
        }
    }, duration);

    function updateCountdown() {
        if (!pendingAction) {
            clearNopeWindowExpiry();
            return;
        }
        const elapsed = Date.now() - startTime;
        const remaining = Math.max(0, Math.ceil((duration - elapsed) / 1000));
        GameState.mutate(function (state) {
            if (state.modalData) {
                state.modalData.nopeCountdown = remaining;
            }
        });
    }

    updateCountdown();
    countdownInterval = setInterval(updateCountdown, 500);
}

function clearNopeWindowExpiry() {
    if (windowExpiryTimeout) {
        clearTimeout(windowExpiryTimeout);
        windowExpiryTimeout = null;
    }
    if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
    }
}

function handleNopeResponse(wantNope, playerId) {
    if (!pendingAction) {
        return false;
    }

    if (wantNope) {
        return playNope(playerId);
    } else {
        debug(`[Module 8] Player ${playerId} declined to nope`);

        const eligible = getEligibleNopePlayers().filter((p) => p.id !== playerId);

        if (eligible.length === 0) {
            closeNopeWindow();
        }

        return true;
    }
}

function forceCloseNopeWindow() {
    return closeNopeWindow();
}

const Nope = Object.freeze({
    openNopeWindow,
    playNope,
    closeNopeWindow,
    forceCloseNopeWindow,
    isActionNoped,
    getNopeStack,
    getPendingAction,
    canPlayerNope,
    getEligibleNopePlayers,
    isNopeWindowActive,
    getNopeSummary,
    handleNopeResponse
});

export {Nope};
