// Module 3 — Game State (overview: TECHNICAL.md § Module 3)

import {GAME_CONFIG, debug} from './constants.js';

debug('[Module 3: Game State Manager] Loading...');

function createInitialState() {
    return {
        gamePhase: GAME_CONFIG.PHASES.SETUP,

        players: [],
        currentPlayerIndex: 0,

        drawPile: [],
        discardPile: [],

        turnPhase: 'action',
        cardsPlayed: [],
        lastPlayedCardId: null,
        lastDrawnCardId: null,
        lastStolenCardId: null,
        lastStolenFromPlayerId: null,
        lastStolenFromDiscard: false,
        attackTurnsRemaining: 0,
        pendingAttackForNext: 0,

        nopeWindowActive: false,
        nopeWindowCard: null,
        nopeWindowExpires: null,

        activeModal: null,
        modalData: {},

        actionLog: [],
        lastAction: null,

        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
}

let gameState = createInitialState();
const observers = [];

function subscribe(callback) {
    if (typeof callback !== 'function') {
        throw new Error('subscribe(): callback must be a function');
    }

    observers.push(callback);
    debug(`[Module 3] Subscriber added (${observers.length} total)`);

    return function unsubscribe() {
        const index = observers.indexOf(callback);
        if (index > -1) {
            observers.splice(index, 1);
            debug(`[Module 3] Subscriber removed (${observers.length} remaining)`);
        }
    };
}

function notifyObservers(changes) {
    observers.forEach((callback) => {
        try {
            callback(gameState, changes);
        } catch (error) {
            console.error('[Module 3] Observer callback error:', error);
        }
    });
}

function deepClone(obj) {
    if (typeof structuredClone === 'function') {
        return structuredClone(obj);
    }
    return JSON.parse(JSON.stringify(obj));
}

function deepFreeze(obj) {
    if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
        Object.freeze(obj);
        const keys = Object.keys(obj);
        for (let i = 0; i < keys.length; i++) {
            deepFreeze(obj[keys[i]]);
        }
    }
    return obj;
}

function getState() {
    const config = (typeof window !== 'undefined' && window.GAME_CONFIG) || GAME_CONFIG;
    if (config.DEBUG) {
        return deepFreeze(deepClone(gameState));
    }
    return gameState;
}

function mutate(fn) {
    if (typeof fn !== 'function') {
        console.error('[Module 3] mutate: fn must be a function');
        return false;
    }

    try {
        fn(gameState);
        gameState.updatedAt = new Date().toISOString();
        notifyObservers({_mutate: true});
        return true;
    } catch (error) {
        console.error('[Module 3] mutate error:', error);
        return false;
    }
}

function getStateProperty(path) {
    if (!path || typeof path !== 'string') {
        return undefined;
    }

    const keys = path.split('.');
    let value = gameState;

    for (const key of keys) {
        if (value && typeof value === 'object' && key in value) {
            value = value[key];
        } else {
            return undefined;
        }
    }

    return value;
}

function setState(updates) {
    if (!updates || typeof updates !== 'object') {
        console.error('[Module 3] setState: updates must be an object');
        return false;
    }

    try {
        const changes = {};
        let hasChanges = false;

        Object.entries(updates).forEach(([key, value]) => {
            if (gameState[key] !== value) {
                changes[key] = {
                    old: gameState[key],
                    new: value
                };
                hasChanges = true;
            }
        });

        if (!hasChanges) {
            return true;
        }

        Object.assign(gameState, updates);
        gameState.updatedAt = new Date().toISOString();

        notifyObservers(changes);

        return true;
    } catch (error) {
        console.error('[Module 3] setState error:', error);
        return false;
    }
}

function setStateProperty(path, value) {
    if (!path || typeof path !== 'string') {
        console.error('[Module 3] setStateProperty: path must be a non-empty string');
        return false;
    }

    try {
        const keys = path.split('.');
        const lastKey = keys.pop();
        let target = gameState;

        for (const key of keys) {
            if (!(key in target)) {
                console.error(`[Module 3] setStateProperty: Path not found: ${path}`);
                return false;
            }
            target = target[key];
        }

        const oldValue = target[lastKey];
        if (oldValue === value) {
            return true;
        }

        target[lastKey] = value;
        gameState.updatedAt = new Date().toISOString();

        const changes = {};
        changes[path] = {old: oldValue, new: value};
        notifyObservers(changes);

        return true;
    } catch (error) {
        console.error('[Module 3] setStateProperty error:', error);
        return false;
    }
}

function reset() {
    gameState = createInitialState();
    debug('[Module 3] Game state reset');

    notifyObservers({_reset: true});
}

function logAction(action) {
    if (!action || typeof action !== 'object') {
        return;
    }

    const logEntry = {
        ...action,
        timestamp: new Date().toISOString(),
        sequenceNumber: gameState.actionLog.length
    };

    gameState.actionLog.push(logEntry);
    gameState.lastAction = logEntry;
    gameState.updatedAt = new Date().toISOString();

    notifyObservers({
        actionLog: {
            old: gameState.actionLog.length - 1,
            new: gameState.actionLog.length
        }
    });
}

function getStateSummary() {
    return {
        gamePhase: gameState.gamePhase,
        playerCount: gameState.players.length,
        currentPlayer: gameState.currentPlayerIndex,
        drawPileSize: gameState.drawPile.length,
        discardPileSize: gameState.discardPile.length,
        actionLogSize: gameState.actionLog.length,
        nopeWindowActive: gameState.nopeWindowActive,
        observerCount: observers.length,
        updatedAt: gameState.updatedAt
    };
}

const GameState = Object.freeze({
    getState,
    getStateProperty,
    setState,
    setStateProperty,
    mutate,
    subscribe,
    reset,
    logAction,
    getStateSummary
});

export {GameState};
