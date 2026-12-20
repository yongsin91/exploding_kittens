// Module 2 — Deck (overview: TECHNICAL.md § Module 2)

import {CARD_TYPES, DECK_COMPOSITION, GAME_CONFIG, debug} from './01-constants.js';

debug('[Module 2: Deck & Shuffle] Loading...');

function shuffle(array) {
    if (!array || !Array.isArray(array)) {
        console.warn('[Module 2] shuffle() called with non-array:', array);
        return [];
    }

    const shuffled = [...array];
    const length = shuffled.length;

    for (let i = length - 1; i > 0; i--) {
        const randomIndex = Math.floor(Math.random() * (i + 1));

        [shuffled[i], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[i]];
    }

    return shuffled;
}

function generateCardInstances() {
    const cards = [];

    DECK_COMPOSITION.forEach(({type, count}) => {
        const cardType = CARD_TYPES[type];

        if (!cardType) {
            console.warn(`[Module 2] Unknown card type: ${type}`);
            return;
        }

        for (let i = 0; i < count; i++) {
            cards.push({
                instanceId: `${type}-${i + 1}`,
                type: type,
                cornerIcon: cardType.cornerIcon,
                emoji: cardType.emoji,
                name: cardType.name
            });
        }
    });

    return cards;
}

function removeExplodingKittens(deck) {
    const removedKittens = [];
    const cleanDeck = [];

    deck.forEach((card) => {
        if (card.type === 'exploding_kitten') {
            removedKittens.push(card);
        } else {
            cleanDeck.push(card);
        }
    });

    return {cleanDeck, removedKittens};
}

function removeDefuses(deck) {
    const removedDefuses = [];
    const cleanDeck = [];

    deck.forEach((card) => {
        if (card.type === 'defuse') {
            removedDefuses.push(card);
        } else {
            cleanDeck.push(card);
        }
    });

    return {cleanDeck, removedDefuses};
}

// The playerCount parameter controls the Exploding Kitten count so that
// there is exactly one fewer EK than players (per the game rules).
// Initial hand dealing and Defuse distribution are handled by Module 13
// (Game Flow), which temporarily removes EKs/Defuses before dealing and
// re-inserts them afterwards.
function createDeck(playerCount) {
    if (!Number.isInteger(playerCount)) {
        throw new Error(`createDeck(): playerCount must be an integer, got ${playerCount}`);
    }

    if (playerCount < GAME_CONFIG.MIN_PLAYERS || playerCount > GAME_CONFIG.MAX_PLAYERS) {
        throw new Error(
            `createDeck(): playerCount must be ${GAME_CONFIG.MIN_PLAYERS}-${GAME_CONFIG.MAX_PLAYERS}, got ${playerCount}`
        );
    }

    const ekCount = playerCount - 1;
    const expectedDeckSize = 52 + ekCount; // 46 non-EK/Defuse + 6 Defuse + ekCount EKs

    debug(
        `[Module 2] Creating ${expectedDeckSize}-card deck for ${playerCount} players (${ekCount} Exploding Kittens)...`
    );

    try {
        let deck = generateCardInstances();
        debug(`[Module 2] Generated ${deck.length} card instances`);

        const ekResult = removeExplodingKittens(deck);
        deck = ekResult.cleanDeck.concat(ekResult.removedKittens.slice(0, ekCount));

        if (deck.length !== expectedDeckSize) {
            throw new Error(`Expected ${expectedDeckSize} cards, generated ${deck.length}`);
        }

        deck = shuffle(deck);
        debug(`[Module 2] Shuffled ${expectedDeckSize}-card deck`);

        const summary = getDeckSummary(deck);
        const expectedCounts = {
            exploding_kitten: ekCount,
            defuse: 6,
            nope: 5,
            attack: 4,
            skip: 4,
            favor: 4,
            shuffle: 4,
            see_the_future: 5,
            tacocat: 4,
            cattermelon: 4,
            hairy_potato_cat: 4,
            beard_cat: 4,
            rainbow_cat: 4
        };

        let compositionValid = true;
        Object.entries(expectedCounts).forEach(([type, expected]) => {
            if (summary[type] !== expected) {
                console.warn(
                    `[Module 2] Warning: ${type} count is ${summary[type]}, expected ${expected}`
                );
                compositionValid = false;
            }
        });

        debug(
            `[Module 2] ✓ Deck created successfully (${expectedDeckSize} cards, ${ekCount} Exploding Kittens, ready for gameplay)`
        );

        return deck;
    } catch (error) {
        console.error(`[Module 2] Error creating deck:`, error);
        throw error;
    }
}

function getDeckSummary(deck) {
    const summary = {};

    deck.forEach((card) => {
        if (!summary[card.type]) {
            summary[card.type] = 0;
        }
        summary[card.type]++;
    });

    return summary;
}

const Deck = Object.freeze({shuffle, createDeck, removeExplodingKittens, removeDefuses});

export {Deck};
