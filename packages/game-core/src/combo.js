// Module 7 — Combo (overview: TECHNICAL.md § Module 7)

import {CARD_TYPES, COMBO_TYPES, debug} from './constants.js';
import {GameState} from './state.js';
import {Player} from './player.js';

debug('[Module 7: Combo Resolver] Loading...');

// Tells the renderer where a just-received card came from so it can fly the
// card in. Set before the card lands in the hand, so the hand render
// that follows still sees the marker.
function markSteal(cardId, fromPlayerId, fromDiscard) {
    GameState.setState({
        lastStolenCardId: cardId,
        lastStolenFromPlayerId: fromPlayerId ?? null,
        lastStolenFromDiscard: Boolean(fromDiscard)
    });
}

function detectCombo(cards) {
    if (!Array.isArray(cards) || cards.length === 0) {
        return null;
    }

    const fiveDifferent = detectFiveDifferent(cards);
    if (fiveDifferent) {
        return fiveDifferent;
    }

    const threeOfAKind = detectThreeOfAKind(cards);
    if (threeOfAKind) {
        return threeOfAKind;
    }

    const twoOfAKind = detectTwoOfAKind(cards);
    if (twoOfAKind) {
        return twoOfAKind;
    }

    return null;
}

function buildTwoOfAKind(icon, cardsWithIcon) {
    return {
        type: 'two_of_a_kind',
        comboType: 'two_of_a_kind',
        icon,
        cards: cardsWithIcon.slice(0, 2),
        cardCount: cardsWithIcon.length,
        action: 'steal_random',
        description: `Two ${icon}s! Steal a random card from target.`
    };
}

function buildThreeOfAKind(icon, cardsWithIcon) {
    return {
        type: 'three_of_a_kind',
        comboType: 'three_of_a_kind',
        icon,
        cards: cardsWithIcon.slice(0, 3),
        cardCount: cardsWithIcon.length,
        action: 'steal_named',
        description: `Three ${icon}s! Name a card to steal from target.`
    };
}

function groupByIcon(cards) {
    const groups = {};
    const order = [];

    cards
        .filter((c) => c.cornerIcon)
        .forEach((card) => {
            if (!groups[card.cornerIcon]) {
                groups[card.cornerIcon] = [];
                order.push(card.cornerIcon);
            }
            groups[card.cornerIcon].push(card);
        });

    return {groups, order};
}

// Every combo the hand can form, not just the best tier: pairs and triples
// per icon group, then the five-different option.
function detectAllCombos(cards) {
    if (!Array.isArray(cards) || cards.length === 0) {
        return [];
    }

    const {groups, order} = groupByIcon(cards);
    const combos = [];

    order.forEach((icon) => {
        const cardsWithIcon = groups[icon];
        if (cardsWithIcon.length >= 2) {
            combos.push(buildTwoOfAKind(icon, cardsWithIcon));
        }
        if (cardsWithIcon.length >= 3) {
            combos.push(buildThreeOfAKind(icon, cardsWithIcon));
        }
    });

    const fiveDifferent = detectFiveDifferent(cards);
    if (fiveDifferent) {
        combos.push(fiveDifferent);
    }

    return combos;
}

function detectTwoOfAKind(cards) {
    const {groups} = groupByIcon(cards);

    for (const [icon, cardsWithIcon] of Object.entries(groups)) {
        if (cardsWithIcon.length >= 2) {
            return buildTwoOfAKind(icon, cardsWithIcon);
        }
    }

    return null;
}

function detectThreeOfAKind(cards) {
    const {groups} = groupByIcon(cards);

    for (const [icon, cardsWithIcon] of Object.entries(groups)) {
        if (cardsWithIcon.length >= 3) {
            return buildThreeOfAKind(icon, cardsWithIcon);
        }
    }

    return null;
}

function detectFiveDifferent(cards) {
    const iconCards = cards.filter((c) => c.cornerIcon);

    if (iconCards.length < 5) {
        return null;
    }

    const uniqueIcons = new Set();
    const usedCards = [];

    for (const card of iconCards) {
        if (!uniqueIcons.has(card.cornerIcon)) {
            uniqueIcons.add(card.cornerIcon);
            usedCards.push(card);

            if (uniqueIcons.size === 5) {
                return {
                    type: 'five_different',
                    comboType: 'five_different',
                    icons: Array.from(uniqueIcons),
                    cards: usedCards,
                    action: 'pick_from_discard',
                    description: `Five Different! Pick a card from the discard pile.`
                };
            }
        }
    }

    return null;
}

function resolveCombo(comboInfo, playerId, targetId = null, namedCard = null) {
    if (!comboInfo || !comboInfo.type) {
        return {
            success: false,
            error: 'Invalid combo info'
        };
    }

    const player = Player.getPlayerById(playerId);
    if (!player) {
        return {success: false, error: 'Player not found'};
    }

    try {
        switch (comboInfo.type) {
            case 'two_of_a_kind':
                return resolveTwoOfAKind(comboInfo, playerId, targetId);

            case 'three_of_a_kind':
                return resolveThreeOfAKind(comboInfo, playerId, targetId, namedCard);

            case 'five_different':
                return resolveFiveDifferent(comboInfo, playerId);

            default:
                return {success: false, error: `Unknown combo type: ${comboInfo.type}`};
        }
    } catch (error) {
        console.error('[Module 7] resolveCombo error:', error);
        return {success: false, error: error.message};
    }
}

function getComboCardName(comboInfo) {
    const firstCard = comboInfo && comboInfo.cards && comboInfo.cards[0];
    if (firstCard && firstCard.name) {
        return firstCard.name;
    }
    if (firstCard && CARD_TYPES[firstCard.type]) {
        return CARD_TYPES[firstCard.type].name;
    }
    return 'cards';
}

function getCardTypeName(type) {
    const cardDef = CARD_TYPES[type];
    return cardDef ? cardDef.name : type;
}

function resolveTwoOfAKind(comboInfo, playerId, targetId) {
    const player = Player.getPlayerById(playerId);
    const target = targetId !== null ? Player.getPlayerById(targetId) : null;

    if (!target || !target.isAlive) {
        return {
            success: false,
            error: 'Invalid target'
        };
    }

    const targetHand = target.hand;
    const comboName = getComboCardName(comboInfo);
    if (targetHand.length === 0) {
        GameState.logAction({
            type: 'COMBO_RESOLVED',
            comboType: 'two_of_a_kind',
            playerId,
            playerName: player.name,
            targetId,
            targetName: target.name,
            stolenCard: null,
            description: `${player.name} played Two of a Kind (${comboName}) but ${target.name}'s hand was empty!`
        });

        return {
            success: true,
            comboType: 'two_of_a_kind',
            stolenCard: null,
            description: `${target.name}'s hand is empty!`,
            requiresNopeResolution: true
        };
    }

    const randomIndex = Math.floor(Math.random() * targetHand.length);
    const stolenCard = targetHand[randomIndex];

    markSteal(stolenCard.instanceId, targetId, false);
    Player.removeCardFromHand(targetId, stolenCard.instanceId);
    Player.addCardToHand(playerId, stolenCard);

    GameState.logAction({
        type: 'COMBO_RESOLVED',
        comboType: 'two_of_a_kind',
        playerId,
        playerName: player.name,
        targetId,
        targetName: target.name,
        stolenCard: stolenCard.type,
        description: `${player.name} played Two of a Kind (${comboName}) and stole the ${stolenCard.name} from ${target.name}!`
    });

    return {
        success: true,
        comboType: 'two_of_a_kind',
        stolenCard,
        targetName: target.name,
        description: `${player.name} stole the ${stolenCard.name} from ${target.name}!`,
        requiresNopeResolution: true
    };
}

function resolveThreeOfAKind(comboInfo, playerId, targetId, namedCard) {
    const player = Player.getPlayerById(playerId);
    const target = targetId !== null ? Player.getPlayerById(targetId) : null;

    if (!target || !target.isAlive) {
        return {
            success: false,
            error: 'Invalid target'
        };
    }

    if (!namedCard) {
        return {
            success: false,
            requiresUI: true,
            error: 'Must name a card type'
        };
    }

    const cardToSteal = Player.findCardInHand(targetId, namedCard);
    const comboName = getComboCardName(comboInfo);
    const namedName = getCardTypeName(namedCard);

    if (!cardToSteal) {
        GameState.logAction({
            type: 'COMBO_RESOLVED',
            comboType: 'three_of_a_kind',
            playerId,
            playerName: player.name,
            targetId,
            targetName: target.name,
            namedCard,
            stolenCard: null,
            description: `${player.name} played Three of a Kind (${comboName}) but ${target.name} had no ${namedName}!`
        });

        return {
            success: true,
            comboType: 'three_of_a_kind',
            stolenCard: null,
            namedCard,
            description: `${target.name} doesn't have a ${namedName}!`,
            requiresNopeResolution: true
        };
    }

    markSteal(cardToSteal.instanceId, targetId, false);
    Player.removeCardFromHand(targetId, cardToSteal.instanceId);
    Player.addCardToHand(playerId, cardToSteal);

    GameState.logAction({
        type: 'COMBO_RESOLVED',
        comboType: 'three_of_a_kind',
        playerId,
        playerName: player.name,
        targetId,
        targetName: target.name,
        namedCard,
        stolenCard: cardToSteal.type,
        description: `${player.name} played Three of a Kind (${comboName}) and stole the ${cardToSteal.name} from ${target.name}!`
    });

    return {
        success: true,
        comboType: 'three_of_a_kind',
        stolenCard: cardToSteal,
        namedCard,
        targetName: target.name,
        description: `${player.name} stole the ${cardToSteal.name} from ${target.name}!`,
        requiresNopeResolution: true
    };
}

function resolveFiveDifferent(comboInfo, playerId) {
    const player = Player.getPlayerById(playerId);
    const state = GameState.getState();

    if (state.discardPile.length === 0) {
        return {
            success: true,
            comboType: 'five_different',
            pickedCard: null,
            description: 'Discard pile is empty!',
            requiresNopeResolution: false
        };
    }

    GameState.setState({
        activeModal: 'discard-browser-modal',
        modalData: {
            playerId,
            discardPile: state.discardPile,
            comboType: 'five_different'
        }
    });

    GameState.logAction({
        type: 'COMBO_ACTIVATED',
        comboType: 'five_different',
        playerId,
        playerName: player.name,
        description: `${player.name} played Five Different! Opening discard pile selection...`
    });

    return {
        success: true,
        comboType: 'five_different',
        description: 'Five Different! Pick a card from the discard pile.',
        requiresUI: true,
        requiresNopeResolution: true // Five Different IS nopeable per official rules
    };
}

function pickFromDiscard(playerId, cardInstanceId) {
    const player = Player.getPlayerById(playerId);

    if (!player) {
        return {success: false, error: 'Player not found'};
    }

    let pickedCard = null;

    GameState.mutate(function (state) {
        const cardIndex = state.discardPile.findIndex((c) => c.instanceId === cardInstanceId);

        if (cardIndex === -1) {
            return;
        }

        pickedCard = state.discardPile.splice(cardIndex, 1)[0];
    });

    if (!pickedCard) {
        return {success: false, error: 'Card not found in discard pile'};
    }

    markSteal(pickedCard.instanceId, null, true);
    Player.addCardToHand(playerId, pickedCard);
    GameState.setState({activeModal: null});

    GameState.logAction({
        type: 'CARD_PICKED_FROM_DISCARD',
        playerId,
        playerName: player.name,
        pickedCard: pickedCard.type,
        description: `${player.name} picked ${pickedCard.emoji} ${pickedCard.name} from the discard pile!`
    });

    return {
        success: true,
        pickedCard,
        description: `${player.name} picked ${pickedCard.emoji} from discard!`
    };
}

function removeComboCards(playerId, cardInstanceIds) {
    if (!Array.isArray(cardInstanceIds) || cardInstanceIds.length === 0) {
        return false;
    }

    let allRemoved = true;
    const removedCards = [];

    cardInstanceIds.forEach((cardId) => {
        const removed = Player.removeCardFromHand(playerId, cardId);
        if (removed) {
            removedCards.push(removed);
        } else {
            allRemoved = false;
        }
    });

    if (removedCards.length > 0) {
        GameState.mutate(function (state) {
            state.discardPile.push(...removedCards);
        });
    }

    return allRemoved;
}

function getComboDescription(comboInfo) {
    if (!comboInfo) {
        return 'Unknown combo';
    }

    const descriptions = {
        two_of_a_kind: `Two ${comboInfo.icon}s! Steal a random card from any player.`,
        three_of_a_kind: `Three ${comboInfo.icon}s! Name a card to steal from any player.`,
        five_different: 'Five Different! Pick any card from the discard pile.'
    };

    return descriptions[comboInfo.type] || comboInfo.description || 'No description';
}

function canComboBeNoped(comboInfo) {
    if (!comboInfo) {
        return false;
    }

    return (
        comboInfo.type === 'two_of_a_kind' ||
        comboInfo.type === 'three_of_a_kind' ||
        comboInfo.type === 'five_different'
    );
}

const Combo = Object.freeze({
    detectCombo,
    detectAllCombos,
    resolveCombo,
    removeComboCards,
    pickFromDiscard,
    getComboDescription,
    canComboBeNoped
});

export {Combo};
