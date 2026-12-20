// Module 9 — AI (overview: TECHNICAL.md § Module 9)

import {CARD_TYPES, DECK_COMPOSITION, debug} from './01-constants.js';
import {GameState} from './03-game-state.js';
import {Player} from './04-player.js';
import {TurnEngine} from './05-turn-engine.js';
import {CardEffects} from './06-card-effects.js';
import {Combo} from './07-combo.js';

debug('[Module 9: AI Opponent Logic] Loading...');

let difficulty = 'medium';

function setDifficulty(level) {
    if (level === 'easy' || level === 'medium' || level === 'hard') {
        difficulty = level;
    }
}

function getDifficulty() {
    return difficulty;
}

function randomInt(max) {
    return Math.floor(Math.random() * max);
}

function randomPick(arr) {
    if (!arr || arr.length === 0) return null;
    return arr[randomInt(arr.length)];
}

function countCardsByType(hand) {
    const counts = {};
    hand.forEach(function (card) {
        counts[card.type] = (counts[card.type] || 0) + 1;
    });
    return counts;
}

function findCardsOfType(hand, type) {
    return hand.filter(function (c) {
        return c.type === type;
    });
}

function getTotalDeckCount(type) {
    for (let i = 0; i < DECK_COMPOSITION.length; i++) {
        if (DECK_COMPOSITION[i].type === type) {
            return DECK_COMPOSITION[i].count;
        }
    }
    return 0;
}

function getCatCards(hand) {
    return hand.filter(function (c) {
        return c.cornerIcon;
    });
}

function getCardValue(cardType) {
    const values = {
        exploding_kitten: 0,
        defuse: 100,
        attack: 70,
        skip: 60,
        see_the_future: 50,
        nope: 40,
        shuffle: 25,
        favor: 30,
        tacocat: 10,
        cattermelon: 10,
        hairy_potato_cat: 10,
        beard_cat: 10,
        rainbow_cat: 10
    };
    return values[cardType] || 5;
}

function getAIDecision(playerId) {
    const state = GameState.getState();
    const player = state.players[playerId];
    if (!player || !player.isAlive) {
        return {action: 'draw'};
    }

    if (difficulty === 'easy') {
        return getEasyDecision(playerId, state, player);
    } else if (difficulty === 'hard') {
        return getHardDecision(playerId, state, player);
    } else {
        return getMediumDecision(playerId, state, player);
    }
}

function getEasyDecision(playerId, state, player) {
    if (player.hand.length > 0 && Math.random() < 0.5) {
        const playableCards = player.hand.filter(function (c) {
            return c.type !== 'exploding_kitten' && c.type !== 'defuse';
        });
        if (playableCards.length > 0) {
            const card = randomPick(playableCards);
            let targetId = null;
            if (card.type === 'favor') {
                const others = Player.getOtherAlivePlayers(playerId);
                if (others.length > 0) targetId = randomPick(others).id;
            }
            return {
                action: 'play',
                cardType: card.type,
                cardInstanceId: card.instanceId,
                targetId: targetId
            };
        }
    }
    return {action: 'draw'};
}

function getMediumDecision(playerId, state, player) {
    const hand = player.hand;
    const counts = countCardsByType(hand);

    const memory = getPeekMemory(playerId);
    if (memory && memory.topCard === 'exploding_kitten') {
        const skipCard = findCardsOfType(hand, 'skip');
        if (skipCard.length > 0) {
            return {action: 'play', cardType: 'skip', cardInstanceId: skipCard[0].instanceId};
        }
        const attackCard = findCardsOfType(hand, 'attack');
        if (attackCard.length > 0) {
            return {
                action: 'play',
                cardType: 'attack',
                cardInstanceId: attackCard[0].instanceId
            };
        }
    }

    const nextPlayer = getNextPlayer(playerId, state);
    if (nextPlayer && nextPlayer.hand.length <= 2) {
        const attackCard = findCardsOfType(hand, 'attack');
        if (attackCard.length > 0) {
            return {
                action: 'play',
                cardType: 'attack',
                cardInstanceId: attackCard[0].instanceId
            };
        }
    }

    if (state.drawPile.length <= 8) {
        const seeFutureCard = findCardsOfType(hand, 'see_the_future');
        if (seeFutureCard.length > 0) {
            return {
                action: 'play',
                cardType: 'see_the_future',
                cardInstanceId: seeFutureCard[0].instanceId
            };
        }
    }

    const favorCard = findCardsOfType(hand, 'favor');
    if (favorCard.length > 0) {
        const bestTarget = getBestFavorTarget(playerId, state);
        if (bestTarget !== null) {
            return {
                action: 'play',
                cardType: 'favor',
                cardInstanceId: favorCard[0].instanceId,
                targetId: bestTarget
            };
        }
    }

    const comboDecision = checkComboPlay(playerId, state, player);
    if (comboDecision) {
        return comboDecision;
    }

    if (state.drawPile.length <= 5) {
        const skipCard = findCardsOfType(hand, 'skip');
        if (skipCard.length > 0) {
            return {action: 'play', cardType: 'skip', cardInstanceId: skipCard[0].instanceId};
        }
    }

    return {action: 'draw'};
}

function getHardDecision(playerId, state, player) {
    const decision = getMediumDecision(playerId, state, player);

    const eksInDiscard = state.discardPile.filter(function (c) {
        return c.type === 'exploding_kitten';
    }).length;
    const eksRemaining = state.players.length - 1 - eksInDiscard;
    const ekProbability = eksRemaining / Math.max(state.drawPile.length, 1);

    if (ekProbability > 0.3 && decision.action === 'draw') {
        const skipCard = findCardsOfType(player.hand, 'skip');
        if (skipCard.length > 0) {
            return {action: 'play', cardType: 'skip', cardInstanceId: skipCard[0].instanceId};
        }
        const attackCard = findCardsOfType(player.hand, 'attack');
        if (attackCard.length > 0) {
            return {
                action: 'play',
                cardType: 'attack',
                cardInstanceId: attackCard[0].instanceId
            };
        }
    }

    if (ekProbability > 0.2 && decision.action === 'draw') {
        const shuffleCard = findCardsOfType(player.hand, 'shuffle');
        if (shuffleCard.length > 0 && Math.random() < 0.5) {
            return {
                action: 'play',
                cardType: 'shuffle',
                cardInstanceId: shuffleCard[0].instanceId
            };
        }
    }

    return decision;
}

function checkComboPlay(playerId, state, player) {
    const catCards = getCatCards(player.hand);
    if (catCards.length < 2) return null;

    const counts = countCardsByType(player.hand);

    for (const type in counts) {
        if (counts[type] >= 3 && CARD_TYPES[type] && CARD_TYPES[type].cornerIcon) {
            const matching3 = findCardsOfType(player.hand, type).slice(0, 3);
            const namedCard = aiNameCardForThreeOfKind(playerId);
            return {
                action: 'play',
                combo: true,
                comboType: 'three_of_a_kind',
                comboCards: matching3.map(function (c) {
                    return c.instanceId;
                }),
                namedCard: namedCard
            };
        }
    }

    for (const type2 in counts) {
        if (counts[type2] >= 2 && CARD_TYPES[type2] && CARD_TYPES[type2].cornerIcon) {
            const matching = findCardsOfType(player.hand, type2).slice(0, 2);
            const targetId = getBestStealTarget(playerId, state);
            return {
                action: 'play',
                combo: true,
                comboType: 'two_of_a_kind',
                comboCards: matching.map(function (c) {
                    return c.instanceId;
                }),
                targetId: targetId
            };
        }
    }

    return null;
}

function getBestFavorTarget(playerId, state) {
    const others = Player.getOtherAlivePlayers(playerId);
    if (others.length === 0) return null;

    let best = others[0];
    for (let i = 1; i < others.length; i++) {
        if (others[i].hand.length > best.hand.length) {
            best = others[i];
        }
    }
    return best.id;
}

function getBestStealTarget(playerId, state) {
    return getBestFavorTarget(playerId, state);
}

function getNextPlayer(playerId, state) {
    return Player.getNextAlivePlayerAfter(playerId);
}

function getAINopeDecision(playerId, pendingAction) {
    if (!pendingAction) return false;

    const state = GameState.getState();
    const player = state.players[playerId];
    if (!player || !player.isAlive) return false;

    const nopeCards = findCardsOfType(player.hand, 'nope');
    if (nopeCards.length === 0) return false;

    const actionType = pendingAction.type;
    const cardType = pendingAction.cardType;
    const actionPlayerId = pendingAction.playerId;

    if (actionPlayerId === playerId) return false;

    if (difficulty === 'easy') {
        return Math.random() < 0.25;
    }

    if (difficulty === 'hard') {
        if (cardType === 'attack') {
            const nextP = getNextPlayer(actionPlayerId, state);
            if (nextP && nextP.id === playerId) return true;
        }
        if (cardType === 'favor' && pendingAction.targetId === playerId) return true;
        if (cardType === 'see_the_future') return Math.random() < 0.7;
        if (actionType && actionType.indexOf('combo') !== -1) {
            if (pendingAction.targetId === playerId) return true;
            return Math.random() < 0.4;
        }
        if (cardType === 'shuffle') return false;
        if (cardType === 'skip') return Math.random() < 0.2;
        return false;
    }

    if (cardType === 'favor' && pendingAction.targetId === playerId) return true;
    if (cardType === 'attack') {
        const nextPlayer = getNextPlayer(actionPlayerId, state);
        if (nextPlayer && nextPlayer.id === playerId) return true;
    }
    if (cardType === 'see_the_future') return Math.random() < 0.5;
    if (actionType && actionType.indexOf('combo') !== -1 && pendingAction.targetId === playerId) {
        return Math.random() < 0.3;
    }
    if (cardType === 'shuffle') return false;
    return false;
}

function aiChooseFavorCard(playerId) {
    const state = GameState.getState();
    const player = state.players[playerId];
    if (!player || player.hand.length === 0) return null;

    const sortedHand = player.hand.slice().sort(function (a, b) {
        return getCardValue(a.type) - getCardValue(b.type);
    });

    const nonDefuse = sortedHand.filter(function (c) {
        return c.type !== 'defuse';
    });
    if (nonDefuse.length > 0) {
        return nonDefuse[0].instanceId;
    }

    return sortedHand[0].instanceId;
}

function aiChooseDefusePosition(deckSize) {
    if (deckSize === 0) return 0;

    if (difficulty === 'easy') {
        return randomInt(deckSize + 1);
    }

    if (difficulty === 'hard') {
        const basePos = Math.floor(deckSize * 0.75);
        const jitter = randomInt(Math.max(Math.floor(deckSize * 0.15), 2));
        return Math.min(basePos + jitter, deckSize);
    }

    const midPos = Math.floor(deckSize * 0.6);
    const variation = randomInt(Math.max(Math.floor(deckSize * 0.2), 2));
    return Math.min(midPos + variation, deckSize);
}

function aiNameCardForThreeOfKind(playerId) {
    const state = GameState.getState();

    if (difficulty === 'easy') {
        const types = Object.keys(CARD_TYPES);
        return randomPick(
            types.filter(function (t) {
                return t !== 'exploding_kitten';
            })
        );
    }

    const priorities = ['defuse', 'see_the_future', 'attack', 'skip', 'nope', 'favor', 'shuffle'];

    if (difficulty === 'hard') {
        const discardCounts = countCardsByType(state.discardPile);
        for (let i = 0; i < priorities.length; i++) {
            const type = priorities[i];
            const totalInDeck = getTotalDeckCount(type);
            const inDiscard = discardCounts[type] || 0;
            if (inDiscard < totalInDeck) {
                return type;
            }
        }
    }

    // Medium: Check discard pile to avoid naming cards that are fully
    // depleted (all copies in discard → none in opponents' hands), then
    // randomize among the top candidates for unpredictability.
    const discardCounts = countCardsByType(state.discardPile);
    const candidates = priorities.filter(function (type) {
        return (discardCounts[type] || 0) < getTotalDeckCount(type);
    });

    if (candidates.length > 0) {
        const top = candidates.slice(0, 3);
        return randomPick(top);
    }

    return randomPick(priorities);
}

function aiTakeTurn(playerId) {
    const decision = getAIDecision(playerId);
    return decision;
}

const peekMemory = {};

function rememberPeekedCards(playerId, peekedCards) {
    // Store cards in draw order: [0] = top (next draw), [1] = second, [2] = third
    peekMemory[playerId] = {
        topCard: peekedCards[0] ? peekedCards[0].type : null,
        top3: peekedCards.map(function (c) {
            return c.type;
        })
    };
}

function clearPeekMemory(playerId) {
    delete peekMemory[playerId];
}

function getPeekMemory(playerId) {
    return peekMemory[playerId] || null;
}

const AI = Object.freeze({
    setDifficulty: setDifficulty,
    getDifficulty: getDifficulty,

    aiTakeTurn: aiTakeTurn,
    getAIDecision: getAIDecision,
    getAINopeDecision: getAINopeDecision,

    aiChooseFavorCard: aiChooseFavorCard,
    aiChooseDefusePosition: aiChooseDefusePosition,
    aiNameCardForThreeOfKind: aiNameCardForThreeOfKind,

    rememberPeekedCards: rememberPeekedCards,
    clearPeekMemory: clearPeekMemory,
    getPeekMemory: getPeekMemory
});

export {AI};
