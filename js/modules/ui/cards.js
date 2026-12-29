// Card presentation: display ordering, classes, art and card elements.

import {CARD_TYPES} from '@ek/game-core';
import ASSETS from '../00-assets.js';

// Display order for the hand and combo view (#228): CARD_TYPES order, so
// identical cards sit together and the order is deterministic. Cards with an
// unknown type sort last.
const CARD_TYPE_ORDER = Object.freeze(
    Object.keys(CARD_TYPES).reduce(function (order, type, index) {
        order[type] = index;
        return order;
    }, {})
);

/**
 * Return a display-ordered copy of a hand. Pure: the input array (game state)
 * is never mutated or reordered. Ties are broken by instanceId so the same
 * hand always renders in the same order.
 * @param {Array<{type: string, instanceId: string}>} cards
 * @returns {Array<{type: string, instanceId: string}>}
 */
export function sortHandForDisplay(cards) {
    if (!Array.isArray(cards)) return [];

    return cards.slice().sort(function (a, b) {
        const orderA = CARD_TYPE_ORDER[a && a.type];
        const orderB = CARD_TYPE_ORDER[b && b.type];
        const rankA = orderA === undefined ? Number.MAX_SAFE_INTEGER : orderA;
        const rankB = orderB === undefined ? Number.MAX_SAFE_INTEGER : orderB;
        if (rankA !== rankB) return rankA - rankB;

        const idA = (a && a.instanceId) || '';
        const idB = (b && b.instanceId) || '';
        if (idA < idB) return -1;
        if (idA > idB) return 1;
        return 0;
    });
}

const CARD_ABBREVIATIONS = Object.freeze({
    exploding_kitten: 'EK',
    defuse: 'DF',
    nope: 'NO',
    attack: 'AT',
    skip: 'SK',
    favor: 'FA',
    shuffle: 'SH',
    see_the_future: 'SF',
    tacocat: 'TC',
    cattermelon: 'CM',
    hairy_potato_cat: 'HP',
    beard_cat: 'BC',
    rainbow_cat: 'RC'
});

function getCardAbbreviation(cardType) {
    return CARD_ABBREVIATIONS[cardType] || '';
}

export function createCardImage(asset, alt) {
    if (!asset) return null;

    const img = document.createElement('img');
    img.className = 'card-art';
    img.src = asset.src;
    img.alt = alt;
    img.width = asset.width;
    img.height = asset.height;
    img.draggable = false;
    return img;
}

function getCardClass(cardType) {
    const classMap = {
        exploding_kitten: 'exploding',
        defuse: 'defuse',
        attack: 'attack',
        skip: 'skip',
        favor: 'favor',
        shuffle: 'shuffle',
        see_the_future: 'see-future',
        nope: 'nope',
        tacocat: 'cat',
        cattermelon: 'cat',
        hairy_potato_cat: 'cat',
        beard_cat: 'cat',
        rainbow_cat: 'cat'
    };
    return classMap[cardType] || 'cat';
}

export function renderCard(card, options) {
    options = options || {};
    if (!card) {
        return document.createElement('div');
    }

    const clickable = options.clickable || false;
    const selected = options.selected || false;
    const disabled = options.disabled || false;
    const showCorner = options.showCorner !== false;
    const variant = options.variant === 'face' ? 'face' : 'icon';
    const onClick = options.onClick || null;

    const cardEl = document.createElement('div');
    const cardClass = getCardClass(card.type);
    cardEl.classList.add('card');
    cardEl.classList.add('card--' + cardClass);
    cardEl.dataset.instanceId = card.instanceId || '';
    cardEl.dataset.cardType = card.type || '';

    if (selected) cardEl.classList.add('card--selected');
    if (disabled) cardEl.classList.add('card--disabled');
    if (variant === 'face') cardEl.classList.add('card--large');

    const assets = ASSETS.cards[card.type];
    if (assets) {
        const img = createCardImage(assets[variant], card.name || card.type);
        if (img) cardEl.appendChild(img);
    }

    const nameEl = document.createElement('span');
    nameEl.className = 'card-name';
    nameEl.textContent = card.name || card.type || 'Unknown';
    cardEl.appendChild(nameEl);

    const abbreviation = getCardAbbreviation(card.type);
    if (showCorner && abbreviation) {
        const cornerTL = document.createElement('span');
        cornerTL.className = 'card-corner card-corner--tl';
        cornerTL.textContent = abbreviation;
        cardEl.appendChild(cornerTL);

        const cornerTR = document.createElement('span');
        cornerTR.className = 'card-corner card-corner--tr';
        cornerTR.textContent = abbreviation;
        cardEl.appendChild(cornerTR);
    }

    if (clickable && onClick && !disabled) {
        cardEl.style.cursor = 'pointer';
        cardEl.addEventListener('click', function () {
            onClick(card);
        });
        cardEl.setAttribute('role', 'button');
        cardEl.setAttribute('tabindex', '0');
        cardEl.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick(card);
            }
        });
    }

    return cardEl;
}

export function renderCardBack() {
    const el = document.createElement('div');
    el.classList.add('card');
    el.classList.add('card-back');
    const img = createCardImage(ASSETS.back, 'Card back');
    if (img) el.appendChild(img);
    return el;
}

export function renderDeckBack() {
    const pile = document.querySelector('.deck-pile');
    if (!pile) return;

    const slot = pile.querySelector('.card-back');
    if (!slot || slot.querySelector('img')) return;

    slot.textContent = '';
    const img = createCardImage(ASSETS.back, 'Card back');
    if (img) slot.appendChild(img);
}
