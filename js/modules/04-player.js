// Module 4 — Player (overview: TECHNICAL.md § Module 4)

import {GAME_CONFIG, debug} from './01-constants.js';
import {GameState} from './03-game-state.js';

debug('[Module 4: Player Manager] Loading...');

function createPlayer(id, name, isAI = false) {
    if (!Number.isInteger(id) || id < 0) {
        throw new Error('createPlayer(): id must be a non-negative integer');
    }
    if (!name || typeof name !== 'string') {
        throw new Error('createPlayer(): name must be a non-empty string');
    }

    return {
        id,
        name,
        isAI,
        isHuman: !isAI,

        isAlive: true,
        isEliminated: false,

        hand: [],

        turnCount: 0,
        consecutiveAttackTurns: 0, // Turns remaining in attack
        hasTakenTurn: false,

        joinedAt: new Date().toISOString(),
        lastCardPlayedAt: null,

        // Statistics (for future use)
        stats: {
            cardsPlayed: 0,
            cardsDrawn: 0,
            combosUsed: 0,
            nopesPlayed: 0,
            timesEliminated: 0
        }
    };
}

function addCardToHand(playerId, card) {
    if (!Number.isInteger(playerId)) {
        console.error('[Module 4] addCardToHand: playerId must be an integer');
        return false;
    }
    if (!card || typeof card !== 'object') {
        console.error('[Module 4] addCardToHand: card must be an object');
        return false;
    }

    try {
        return GameState.mutate(function (state) {
            const player = state.players[playerId];
            if (!player) {
                debug(`[Module 4] addCardToHand: Player ${playerId} not found`);
                return;
            }
            player.hand.push(card);
        });
    } catch (error) {
        console.error('[Module 4] addCardToHand error:', error);
        return false;
    }
}

function removeCardFromHand(playerId, cardInstanceId) {
    if (!Number.isInteger(playerId)) {
        console.error('[Module 4] removeCardFromHand: playerId must be an integer');
        return null;
    }
    if (!cardInstanceId || typeof cardInstanceId !== 'string') {
        console.error('[Module 4] removeCardFromHand: cardInstanceId must be a string');
        return null;
    }

    try {
        let removedCard = null;
        const success = GameState.mutate(function (state) {
            const player = state.players[playerId];

            if (!player) {
                debug(`[Module 4] removeCardFromHand: Player ${playerId} not found`);
                return;
            }

            const cardIndex = player.hand.findIndex((c) => c.instanceId === cardInstanceId);

            if (cardIndex === -1) {
                debug(`[Module 4] removeCardFromHand: Card ${cardInstanceId} not in hand`);
                return;
            }

            removedCard = player.hand.splice(cardIndex, 1)[0];
        });

        return removedCard;
    } catch (error) {
        console.error('[Module 4] removeCardFromHand error:', error);
        return null;
    }
}

function findCardInHand(playerId, cardType) {
    if (!Number.isInteger(playerId)) {
        return null;
    }
    if (!cardType || typeof cardType !== 'string') {
        return null;
    }

    try {
        const state = GameState.getState();
        const player = state.players[playerId];

        if (!player) {
            return null;
        }

        return player.hand.find((c) => c.type === cardType) || null;
    } catch (error) {
        console.error('[Module 4] findCardInHand error:', error);
        return null;
    }
}

function getCardCountByType(playerId, cardType) {
    if (!Number.isInteger(playerId)) {
        return 0;
    }
    if (!cardType || typeof cardType !== 'string') {
        return 0;
    }

    try {
        const state = GameState.getState();
        const player = state.players[playerId];

        if (!player) {
            return 0;
        }

        return player.hand.filter((c) => c.type === cardType).length;
    } catch (error) {
        console.error('[Module 4] getCardCountByType error:', error);
        return 0;
    }
}

function getHandSize(playerId) {
    if (!Number.isInteger(playerId)) {
        return 0;
    }

    try {
        const state = GameState.getState();
        const player = state.players[playerId];
        return player ? player.hand.length : 0;
    } catch (error) {
        return 0;
    }
}

function killPlayer(playerId) {
    if (!Number.isInteger(playerId)) {
        console.error('[Module 4] killPlayer: playerId must be an integer');
        return false;
    }

    try {
        GameState.mutate(function (state) {
            const player = state.players[playerId];

            if (!player) {
                debug(`[Module 4] killPlayer: Player ${playerId} not found`);
                return;
            }

            for (let i = 0; i < player.hand.length; i++) {
                state.discardPile.push(player.hand[i]);
            }
            player.hand = [];

            player.isAlive = false;
            player.stats.timesEliminated++;
        });

        const player = getPlayerById(playerId);
        GameState.logAction({
            type: 'PLAYER_ELIMINATED',
            playerId,
            playerName: player ? player.name : 'Unknown',
            description: `${player ? player.name : 'Player'} drew an Exploding Kitten without a Defuse`
        });

        return true;
    } catch (error) {
        console.error('[Module 4] killPlayer error:', error);
        return false;
    }
}

function getActivePlayer() {
    try {
        const state = GameState.getState();
        const player = state.players[state.currentPlayerIndex];
        return player || null;
    } catch (error) {
        console.error('[Module 4] getActivePlayer error:', error);
        return null;
    }
}

function getNextAlivePlayerIndex() {
    try {
        const state = GameState.getState();
        const currentIndex = state.currentPlayerIndex;
        const playerCount = state.players.length;

        if (playerCount === 0) {
            return -1;
        }

        let nextIndex = (currentIndex + 1) % playerCount;
        let checked = 0;

        while (checked < playerCount) {
            if (state.players[nextIndex].isAlive) {
                return nextIndex;
            }
            nextIndex = (nextIndex + 1) % playerCount;
            checked++;
        }

        return -1;
    } catch (error) {
        console.error('[Module 4] getNextAlivePlayerIndex error:', error);
        return -1;
    }
}

function getNextAlivePlayerAfter(afterPlayerId) {
    try {
        const state = GameState.getState();
        const playerCount = state.players.length;

        if (playerCount === 0) return null;

        let nextIndex = (afterPlayerId + 1) % playerCount;
        let checked = 0;

        while (checked < playerCount) {
            if (state.players[nextIndex] && state.players[nextIndex].isAlive) {
                return state.players[nextIndex];
            }
            nextIndex = (nextIndex + 1) % playerCount;
            checked++;
        }

        return null;
    } catch (error) {
        console.error('[Module 4] getNextAlivePlayerAfter error:', error);
        return null;
    }
}

function getAlivePlayers() {
    try {
        const state = GameState.getState();
        return state.players.filter((p) => p.isAlive);
    } catch (error) {
        console.error('[Module 4] getAlivePlayers error:', error);
        return [];
    }
}

function getOtherAlivePlayers(excludeId) {
    if (!Number.isInteger(excludeId)) {
        return getAlivePlayers();
    }

    try {
        const state = GameState.getState();
        return state.players.filter((p) => p.isAlive && p.id !== excludeId);
    } catch (error) {
        console.error('[Module 4] getOtherAlivePlayers error:', error);
        return [];
    }
}

function getPlayerById(playerId) {
    if (!Number.isInteger(playerId)) {
        return null;
    }

    try {
        const state = GameState.getState();
        return state.players[playerId] || null;
    } catch (error) {
        console.error('[Module 4] getPlayerById error:', error);
        return null;
    }
}

function getPlayerCountSummary() {
    try {
        const state = GameState.getState();
        const total = state.players.length;
        const alive = state.players.filter((p) => p.isAlive).length;
        const dead = total - alive;

        return {total, alive, dead};
    } catch (error) {
        console.error('[Module 4] getPlayerCountSummary error:', error);
        return {total: 0, alive: 0, dead: 0};
    }
}

const Player = Object.freeze({
    createPlayer,
    addCardToHand,
    removeCardFromHand,
    findCardInHand,
    getCardCountByType,
    getHandSize,
    killPlayer,
    getActivePlayer,
    getNextAlivePlayerIndex,
    getNextAlivePlayerAfter,
    getAlivePlayers,
    getOtherAlivePlayers,
    getPlayerById,
    getPlayerCountSummary
});

export {Player};
