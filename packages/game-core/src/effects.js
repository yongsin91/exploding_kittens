// Module 6 — Card Effects (overview: TECHNICAL.md § Module 6)

import {CARD_TYPES, GAME_CONFIG, debug} from './constants.js';
import {GameState} from './state.js';
import {Player} from './player.js';
import {Deck} from './deck.js';
import {CoreEvents} from './events.js';
import {TurnEngine} from './turn-engine.js';

debug('[Module 6: Card Effect Resolver] Loading...');

function resolveCardEffect(cardType, playerId, targetId = null) {
    if (!cardType || typeof cardType !== 'string') {
        return {
            success: false,
            error: 'Invalid card type'
        };
    }

    const cardDef = CARD_TYPES[cardType];
    if (!cardDef) {
        return {
            success: false,
            error: `Unknown card type: ${cardType}`
        };
    }

    switch (cardType) {
        case 'attack':
            return handleAttack(playerId);
        case 'skip':
            return handleSkip(playerId);
        case 'favor':
            return handleFavor(playerId, targetId);
        case 'shuffle':
            return handleShuffle(playerId);
        case 'see_the_future':
            return handleSeeTheFuture(playerId);
        case 'nope':
            return handleNope(playerId);

        case 'tacocat':
        case 'cattermelon':
        case 'hairy_potato_cat':
        case 'beard_cat':
        case 'rainbow_cat':
            return {
                success: true,
                effectType: 'cat_card',
                description: `${cardDef.name} played (check for combos)`
            };

        case 'exploding_kitten':
            return {
                success: false,
                error: 'Exploding Kitten cannot be played - only drawn'
            };

        default:
            return {
                success: false,
                error: `No effect handler for ${cardType}`
            };
    }
}

function handleAttack(playerId) {
    try {
        const player = Player.getPlayerById(playerId);
        if (!player) {
            return {success: false, error: 'Player not found'};
        }

        const state = GameState.getState();
        const currentRemaining = state.attackTurnsRemaining;
        const turnsToPass = (currentRemaining > 0 ? currentRemaining : 0) + 2;

        GameState.logAction({
            type: 'CARD_PLAYED',
            cardType: 'attack',
            playerId,
            playerName: player.name,
            description: `${player.name} played Attack! Next player takes ${turnsToPass} turns.`
        });

        return {
            success: true,
            effectType: 'attack',
            turnsGranted: turnsToPass,
            targetPlayer: 'next',
            requiresNopeResolution: true
        };
    } catch (error) {
        console.error('[Module 6] handleAttack error:', error);
        return {success: false, error: error.message};
    }
}

function handleSkip(playerId) {
    try {
        const player = Player.getPlayerById(playerId);
        if (!player) {
            return {success: false, error: 'Player not found'};
        }

        const wasUnderAttack = TurnEngine.isUnderAttack();

        if (wasUnderAttack) {
            GameState.logAction({
                type: 'CARD_PLAYED',
                cardType: 'skip',
                playerId,
                playerName: player.name,
                description: `${player.name} played Skip to end one attack turn.`
            });

            return {
                success: true,
                effectType: 'skip',
                cancelled: null,
                requiresNopeResolution: true
            };
        } else {
            GameState.logAction({
                type: 'CARD_PLAYED',
                cardType: 'skip',
                playerId,
                playerName: player.name,
                description: `${player.name} played Skip and skipped drawing a card.`
            });

            return {
                success: true,
                effectType: 'skip',
                cancelled: null,
                requiresNopeResolution: true
            };
        }
    } catch (error) {
        console.error('[Module 6] handleSkip error:', error);
        return {success: false, error: error.message};
    }
}

function handleFavor(playerId, targetId) {
    try {
        const player = Player.getPlayerById(playerId);
        const target = targetId !== null ? Player.getPlayerById(targetId) : null;

        if (!player) {
            return {success: false, error: 'Player not found'};
        }

        if (targetId !== null && !target) {
            return {success: false, error: 'Target player not found'};
        }

        GameState.logAction({
            type: 'CARD_PLAYED',
            cardType: 'favor',
            playerId,
            playerName: player.name,
            targetId,
            targetName: target ? target.name : 'unknown',
            description: `${player.name} played Favor on ${target ? target.name : 'someone'}`
        });

        return {
            success: true,
            effectType: 'favor',
            requiresUI: true,
            requiresNopeResolution: true
        };
    } catch (error) {
        console.error('[Module 6] handleFavor error:', error);
        return {success: false, error: error.message};
    }
}

function executeShuffle() {
    try {
        GameState.mutate(function (state) {
            state.drawPile = Deck.shuffle(state.drawPile);
        });
        // One event per effect resolution — guards the issue #6 double-shuffle
        // regression, and gives the server a countable seam to assert on.
        CoreEvents.emit('deck-shuffled');
        CoreEvents.emit('force-render');
        return true;
    } catch (error) {
        console.error('[Module 6] executeShuffle error:', error);
        return false;
    }
}

function handleShuffle(playerId) {
    try {
        const player = Player.getPlayerById(playerId);
        if (!player) {
            return {success: false, error: 'Player not found'};
        }

        GameState.logAction({
            type: 'CARD_PLAYED',
            cardType: 'shuffle',
            playerId,
            playerName: player.name,
            description: `${player.name} played Shuffle and shuffled the deck!`
        });

        return {
            success: true,
            effectType: 'shuffle',
            description: 'Draw pile has been shuffled',
            requiresNopeResolution: true
        };
    } catch (error) {
        console.error('[Module 6] handleShuffle error:', error);
        return {success: false, error: error.message};
    }
}

function handleSeeTheFuture(playerId) {
    try {
        const player = Player.getPlayerById(playerId);
        if (!player) {
            return {success: false, error: 'Player not found'};
        }

        const state = GameState.getState();
        const peekCount = GAME_CONFIG.PEEK_CARD_COUNT || 3;
        const topCards = state.drawPile.slice(-peekCount).reverse();

        GameState.logAction({
            type: 'CARD_PLAYED',
            cardType: 'see_the_future',
            playerId,
            playerName: player.name,
            description: `${player.name} played See the Future!`
        });

        return {
            success: true,
            effectType: 'see_the_future',
            peekedCards: topCards,
            peekCount,
            requiresUI: true,
            requiresNopeResolution: true
        };
    } catch (error) {
        console.error('[Module 6] handleSeeTheFuture error:', error);
        return {success: false, error: error.message};
    }
}

function handleNope(playerId) {
    try {
        const player = Player.getPlayerById(playerId);
        if (!player) {
            return {success: false, error: 'Player not found'};
        }

        GameState.logAction({
            type: 'CARD_PLAYED',
            cardType: 'nope',
            playerId,
            playerName: player.name,
            description: `${player.name} played Nope!`
        });

        return {
            success: true,
            effectType: 'nope',
            description: 'The previous card effect has been cancelled!',
            cancelsCard: true
        };
    } catch (error) {
        console.error('[Module 6] handleNope error:', error);
        return {success: false, error: error.message};
    }
}

function getEffectDescription(cardType) {
    const cardDef = CARD_TYPES[cardType];

    if (!cardDef) {
        return 'Unknown card';
    }

    const descriptions = {
        attack: 'Pass your turn to the next player. They take 2 turns.',
        skip: 'End your turn without drawing a card.',
        favor: 'Force any player to give you 1 card. They choose which card to give.',
        shuffle: 'Shuffle the deck.',
        see_the_future: 'Peek at the top 3 cards of the deck.',
        defuse: 'When you draw an Exploding Kitten, you can play this to put it back.',
        nope: 'Cancel an action (Attack, Skip, Favor, Shuffle, or See the Future).',
        exploding_kitten: "If you draw this and have no Defuse, you're out!",
        tacocat: 'No effect. Used for Combos.',
        cattermelon: 'No effect. Used for Combos.',
        hairy_potato_cat: 'No effect. Used for Combos.',
        beard_cat: 'No effect. Used for Combos.',
        rainbow_cat: 'No effect. Used for Combos.'
    };

    return descriptions[cardType] || 'No description available';
}

const CardEffects = Object.freeze({
    resolveCardEffect,
    getEffectDescription,
    executeShuffle
});

export {CardEffects};
