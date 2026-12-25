// Module 10 — UI Renderer (overview: TECHNICAL.md § Module 10)

import {CARD_TYPES, debug, GameState} from '@ek/game-core';
import ASSETS from './00-assets.js';
import {Sound} from './16-sound.js';

debug('[Module 10: UI Renderer] Loading...');

let dom = {};

let lastDiscardTopInstanceId = null;
let lastHandKey = '';
let lastHandPlayerIndex = -1;
let lastHandInstanceIds = new Set();
let lastOpponentSignature = '';
let gameOverSoundPlayed = false;
let soundToggleBound = false;

function cacheDOM() {
    dom = {
        setupScreen: document.getElementById('setup-screen'),
        gameScreen: document.getElementById('game-screen'),
        gameOverScreen: document.getElementById('game-over-screen'),

        deckCount: document.getElementById('deck-count'),
        currentPlayerName: document.getElementById('current-player-name'),
        attackTurnCounter: document.getElementById('attack-turn-counter'),
        discardPile: document.getElementById('discard-pile'),
        discardLabel: document.getElementById('discard-label'),

        opponentsArea: document.getElementById('opponents-area'),
        actionLog: document.getElementById('action-log'),
        logToggle: document.getElementById('log-toggle'),
        soundToggle: document.getElementById('sound-toggle'),
        gameHeader: document.querySelector('.game-header'),

        playerHand: document.getElementById('player-hand'),
        drawBtn: document.getElementById('draw-btn'),
        endTurnBtn: document.getElementById('end-turn-btn'),

        winnerText: document.getElementById('winner-text'),
        statsContainer: document.getElementById('stats-container'),

        peekModal: document.getElementById('peek-modal'),
        peekCards: document.getElementById('peek-cards'),
        defuseModal: document.getElementById('defuse-modal'),
        defuseDeckPicker: document.getElementById('defuse-deck-picker'),
        defuseConfirmBtn: document.getElementById('defuse-confirm-btn'),
        favorTargetModal: document.getElementById('favor-target-modal'),
        favorTargetList: document.getElementById('favor-target-list'),
        favorGiveModal: document.getElementById('favor-give-modal'),
        favorGiveCards: document.getElementById('favor-give-cards'),
        comboModal: document.getElementById('combo-modal'),
        comboCardSelector: document.getElementById('combo-card-selector'),
        comboConfirmBtn: document.getElementById('combo-confirm-btn'),
        nopeModal: document.getElementById('nope-modal'),
        nopeYesBtn: document.getElementById('nope-yes-btn'),
        nopeNoBtn: document.getElementById('nope-no-btn'),
        threeKindModal: document.getElementById('three-kind-modal'),
        cardNameSelect: document.getElementById('card-name-select'),
        threeKindConfirmBtn: document.getElementById('three-kind-confirm-btn'),
        discardBrowserModal: document.getElementById('discard-browser-modal'),
        discardCards: document.getElementById('discard-cards')
    };
}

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
function sortHandForDisplay(cards) {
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

function createCardImage(asset, alt) {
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

// Modal titles that carry a card's pixel icon instead of the legacy emoji
// text (#199). The wording itself stays in index.html; only the icon is
// rendered here because the manifest lives in JS (00-assets.js).
const MODAL_TITLE_ICONS = Object.freeze({
    'peek-title': 'see_the_future',
    'defuse-title': 'defuse',
    'favor-target-title': 'favor',
    'nope-title': 'nope'
});

function createModalTitleIcon(type) {
    const assets = ASSETS.cards[type];
    if (!assets) return null;

    const img = document.createElement('img');
    img.className = 'modal-title__icon';
    img.src = assets.icon.src;
    // Decorative: the title text already names the modal.
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.width = assets.icon.width;
    img.height = assets.icon.height;
    img.draggable = false;
    return img;
}

/**
 * Prepend each mapped title's manifest icon and wrap the static wording in a
 * span, so dynamic title updates (the nope stack counter) keep the icon.
 */
function renderModalTitleIcons() {
    Object.keys(MODAL_TITLE_ICONS).forEach(function (id) {
        const title = document.getElementById(id);
        if (!title || title.querySelector('.modal-title__icon')) return;

        const textEl = document.createElement('span');
        textEl.className = 'modal-title__text';
        textEl.textContent = title.textContent.trim();

        const icon = createModalTitleIcon(MODAL_TITLE_ICONS[id]);
        title.textContent = '';
        title.classList.add('modal-title--with-icon');
        if (icon) title.appendChild(icon);
        title.appendChild(textEl);
    });
}

/**
 * The element that carries a modal title's wording (the inner span once
 * renderModalTitleIcons has run, otherwise the heading itself).
 * @param {string} id
 * @returns {HTMLElement|null}
 */
function getModalTitleTextElement(id) {
    const title = document.getElementById(id);
    if (!title) return null;
    return title.querySelector('.modal-title__text') || title;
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

// Viewer identity — online mode only. Local modes (AI/hot-seat) render from
// the current player's perspective, so this stays null there. In online
// mode each client renders from ITS seat: my hand at the bottom, others as
// opponents, and the draw button enabled only on my turn.
let viewerPlayerId = null;

function setViewerPlayerId(id) {
    viewerPlayerId = Number.isInteger(id) ? id : null;
}

function getViewerIndex(state) {
    return viewerPlayerId !== null ? viewerPlayerId : state.currentPlayerIndex;
}

function getOpponents(state) {
    if (!state || !Array.isArray(state.players)) return [];

    const players = state.players;
    const hasAI = players.some(function (player) {
        return player.isAI;
    });

    if (hasAI) {
        return players.filter(function (player) {
            return player.isAI;
        });
    }

    return players.filter(function (player, index) {
        return index !== getViewerIndex(state);
    });
}

function playerAvatarIndex(playerIndex) {
    return playerIndex % ASSETS.avatars.length;
}

function updateAvatarImage(img, player) {
    const avatar = ASSETS.avatars[playerAvatarIndex(player.id)];
    if (!avatar) return;

    img.src = avatar.src;
    img.alt = player.name;
    img.width = avatar.size;
    img.height = avatar.size;
}

function createAvatarImage(player, extraClass) {
    if (!player || !ASSETS.avatars.length) return null;

    const img = document.createElement('img');
    img.className = 'avatar' + (extraClass ? ' ' + extraClass : '');
    img.draggable = false;
    updateAvatarImage(img, player);
    return img;
}

function renderCard(card, options) {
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

function renderCardBack() {
    const el = document.createElement('div');
    el.classList.add('card');
    el.classList.add('card-back');
    const img = createCardImage(ASSETS.back, 'Card back');
    if (img) el.appendChild(img);
    return el;
}

function renderDeckBack() {
    const pile = document.querySelector('.deck-pile');
    if (!pile) return;

    const slot = pile.querySelector('.card-back');
    if (!slot || slot.querySelector('img')) return;

    slot.textContent = '';
    const img = createCardImage(ASSETS.back, 'Card back');
    if (img) slot.appendChild(img);
}

function renderTableBackground() {
    if (!dom.gameScreen) return;
    dom.gameScreen.style.backgroundImage = `url(${ASSETS.table.src})`;
}

function effectScale(available, frameWidth = 80) {
    if (!Number.isFinite(available) || available <= 0 || frameWidth <= 0) return 1;
    return Math.max(1, Math.floor(available / frameWidth));
}

function effectStyle(name, scale = 1) {
    const effect = ASSETS.effects[name];
    if (!effect) return null;

    const safeScale = Math.max(1, Math.floor(scale) || 1);
    const frameWidth = effect.frameWidth * safeScale;
    const frameHeight = effect.frameHeight * safeScale;
    const sheetWidth = effect.frames * frameWidth;

    return {
        className: `effect effect--${name}`,
        style: {
            '--effect-frame-w': `${frameWidth}px`,
            '--effect-w': `${frameWidth}px`,
            '--effect-h': `${frameHeight}px`,
            '--effect-scale': String(safeScale),
            'background-image': `url(${effect.src})`,
            'background-size': `${sheetWidth}px ${frameHeight}px`,
            'animation-name': `effect-play-${effect.frames}`,
            'animation-timing-function': `steps(${effect.frames})`,
            'animation-duration': `${effect.duration}ms`,
            'animation-iteration-count': '1',
            'animation-fill-mode': 'forwards'
        }
    };
}

function resolveEffectAnchor(container, anchor, effect) {
    if (anchor && typeof anchor.getBoundingClientRect === 'function') {
        const containerRect = container.getBoundingClientRect();
        const rect = anchor.getBoundingClientRect();

        return {
            x: rect.left - containerRect.left + container.scrollLeft + rect.width / 2,
            y: rect.top - containerRect.top + container.scrollTop + rect.height / 2,
            available: rect.width
        };
    }

    if (anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y)) {
        return {x: anchor.x, y: anchor.y, available: effect.frameWidth};
    }

    return null;
}

function playEffect(name, anchor) {
    const effect = ASSETS.effects[name];
    if (!effect) {
        debug(`[Module 10] Unknown effect: ${name}`);
        return null;
    }

    const container = document.querySelector('.game-board');
    if (!container) {
        debug('[Module 10] No game board to play effect in');
        return null;
    }

    const point = resolveEffectAnchor(container, anchor, effect);
    if (!point) return null;

    const scale = effectScale(point.available, effect.frameWidth);
    const {className, style} = effectStyle(name, scale);
    const element = document.createElement('div');
    element.className = className;
    Object.keys(style).forEach((property) => {
        element.style.setProperty(property, style[property]);
    });

    const width = effect.frameWidth * scale;
    const height = effect.frameHeight * scale;
    element.style.left = `${Math.round(point.x - width / 2)}px`;
    element.style.top = `${Math.round(point.y - height / 2)}px`;

    element.addEventListener('animationend', () => element.remove(), {once: true});
    setTimeout(() => element.remove(), effect.duration + 100);
    container.appendChild(element);
    debug(`[Module 10] Playing effect ${name} at scale ${scale}`);

    return element;
}

function render(state) {
    if (!state) return;

    if (state.gamePhase === 'game-over') {
        renderGameOver(state);
        return;
    }

    gameOverSoundPlayed = false;

    if (state.gamePhase === 'active' || state.gamePhase === 'setup') {
        renderGameScreen(state);
    }

    renderModals(state);
}

function renderGameScreen(state) {
    renderDeckInfo(state);
    renderDiscardPile(state);
    renderOpponents(state);
    renderPlayerHand(state);
    renderLog(state);
    updateActionButtons(state);
    updateCurrentPlayerName(state);
    renderAttackTurnCounter(state);
}

function updateCurrentPlayerName(state) {
    if (!dom.currentPlayerName) return;

    const player = state.players[state.currentPlayerIndex];
    dom.currentPlayerName.textContent = player ? player.name + "'s Turn" : 'Waiting...';

    const container = dom.currentPlayerName.parentElement;
    if (!container) return;

    const existing = container.querySelector('.avatar--current');
    if (!player) {
        if (existing) existing.remove();
        return;
    }

    if (existing) {
        updateAvatarImage(existing, player);
        return;
    }

    const avatar = createAvatarImage(player, 'avatar--current');
    if (avatar) container.insertBefore(avatar, dom.currentPlayerName);
}

function renderAttackTurnCounter(state) {
    if (!dom.attackTurnCounter) return;

    const turns = state.attackTurnsRemaining;

    if (turns > 0) {
        dom.attackTurnCounter.textContent =
            '⚔️ ' + turns + ' turn' + (turns > 1 ? 's' : '') + ' remaining';
        dom.attackTurnCounter.classList.remove('hidden');
        dom.attackTurnCounter.classList.remove(
            'attack-turn-counter--red',
            'attack-turn-counter--yellow',
            'attack-turn-counter--green'
        );
        if (turns >= 3) {
            dom.attackTurnCounter.classList.add('attack-turn-counter--red');
        } else if (turns === 2) {
            dom.attackTurnCounter.classList.add('attack-turn-counter--yellow');
        } else {
            dom.attackTurnCounter.classList.add('attack-turn-counter--green');
        }
    } else {
        dom.attackTurnCounter.classList.add('hidden');
        dom.attackTurnCounter.classList.remove(
            'attack-turn-counter--red',
            'attack-turn-counter--yellow',
            'attack-turn-counter--green'
        );
    }
}

function renderDeckInfo(state) {
    if (dom.deckCount) {
        dom.deckCount.textContent = state.drawPile.length;
    }
}

function renderDiscardPile(state) {
    if (!dom.discardPile) return;

    if (dom.discardLabel) {
        dom.discardLabel.textContent = 'Discard (' + state.discardPile.length + ')';
    }

    const topCard =
        state.discardPile.length > 0 ? state.discardPile[state.discardPile.length - 1] : null;

    if (topCard && topCard.instanceId === lastDiscardTopInstanceId) {
        return;
    }

    dom.discardPile.innerHTML = '';

    if (topCard) {
        const cardEl = renderCard(topCard, {disabled: true});

        if (state.lastPlayedCardId && topCard.instanceId === state.lastPlayedCardId) {
            cardEl.classList.add('card--slide-to-discard');
        } else {
            cardEl.classList.add('card--flip');
        }

        lastDiscardTopInstanceId = topCard.instanceId;
        dom.discardPile.appendChild(cardEl);
    } else {
        lastDiscardTopInstanceId = null;
        const empty = document.createElement('span');
        empty.className = 'discard-empty';
        empty.textContent = 'Empty';
        dom.discardPile.appendChild(empty);
    }
}

function populateOpponentPanel(panel, player) {
    panel.innerHTML = '';

    const avatar = createAvatarImage(player, 'avatar--opponent');
    if (avatar) panel.appendChild(avatar);

    const nameEl = document.createElement('div');
    nameEl.className = 'opponent-name';
    nameEl.textContent = player.name + (player.isAI ? ' 🤖' : '');
    if (!player.isAlive) {
        nameEl.textContent += ' 💀';
    }
    panel.appendChild(nameEl);

    const cardCountEl = document.createElement('div');
    cardCountEl.className = 'opponent-card-count';
    cardCountEl.textContent = player.hand.length + ' cards';

    const cardsVisual = document.createElement('div');
    cardsVisual.className = 'opponent-cards-visual';
    const backImg = createCardImage(ASSETS.back, 'Card back');
    if (backImg) {
        backImg.classList.add('card-back-mini');
        cardsVisual.appendChild(backImg);
    }
    cardCountEl.appendChild(cardsVisual);
    panel.appendChild(cardCountEl);

    if (!player.isAlive) {
        const status = document.createElement('div');
        status.className = 'opponent-status opponent-status--dead';
        status.textContent = 'Exploded';
        panel.appendChild(status);
    }
}

function renderOpponents(state) {
    if (!dom.opponentsArea) return;

    const currentPlayerIndex = state.currentPlayerIndex;
    const opponentPlayers = getOpponents(state);

    const signature =
        currentPlayerIndex +
        '|' +
        opponentPlayers
            .map(function (p) {
                return p.id + ':' + p.isAlive + ':' + p.hand.length + ':' + p.name;
            })
            .join('|');

    if (signature === lastOpponentSignature) {
        return;
    }

    const existingPanels = {};
    Array.from(dom.opponentsArea.querySelectorAll('.opponent-panel')).forEach(function (panel) {
        existingPanels[panel.dataset.playerId] = panel;
    });

    const currentIds = opponentPlayers.map(function (p) {
        return String(p.id);
    });
    const existingIds = Object.keys(existingPanels);
    const sameSet =
        currentIds.length === existingIds.length &&
        currentIds.every(function (id) {
            return existingIds.indexOf(id) !== -1;
        });

    if (sameSet) {
        opponentPlayers.forEach(function (player) {
            const panel = existingPanels[String(player.id)];

            if (!player.isAlive) {
                if (!panel.classList.contains('opponent-panel--dead')) {
                    panel.classList.add('opponent-panel--dead');
                    panel.classList.add('opponent-panel--eliminated');
                }
            } else {
                panel.classList.remove('opponent-panel--dead');
                panel.classList.remove('opponent-panel--eliminated');
            }

            panel.classList.toggle(
                'opponent-panel--current',
                player.id === state.currentPlayerIndex
            );

            populateOpponentPanel(panel, player);
            dom.opponentsArea.appendChild(panel);
        });
    } else {
        dom.opponentsArea.innerHTML = '';
        opponentPlayers.forEach(function (player) {
            const panel = document.createElement('div');
            panel.className = 'opponent-panel';
            panel.dataset.playerId = player.id;

            if (!player.isAlive) {
                panel.classList.add('opponent-panel--dead');
                panel.classList.add('opponent-panel--eliminated');
            }

            if (player.id === state.currentPlayerIndex) {
                panel.classList.add('opponent-panel--current');
            }

            populateOpponentPanel(panel, player);
            dom.opponentsArea.appendChild(panel);
        });
    }

    lastOpponentSignature = signature;
}

function renderPlayerHand(state) {
    if (!dom.playerHand) return;

    const player = state.players[getViewerIndex(state)];
    if (!player || !player.isAlive) {
        if (dom.playerHand.children.length > 0) {
            dom.playerHand.innerHTML = '';
        }
        lastHandKey = '';
        lastHandPlayerIndex = -1;
        lastHandInstanceIds = new Set();
        return;
    }

    if (player.isAI) {
        const existing = dom.playerHand.querySelector('.hand-empty');
        if (existing && existing.textContent.indexOf('thinking') !== -1) {
            return;
        }
        dom.playerHand.innerHTML = '';
        const waitMsg = document.createElement('p');
        waitMsg.className = 'hand-empty';
        waitMsg.textContent = '🤖 ' + player.name + ' is thinking...';
        dom.playerHand.appendChild(waitMsg);
        lastHandKey = 'ai:' + getViewerIndex(state);
        lastHandPlayerIndex = getViewerIndex(state);
        lastHandInstanceIds = new Set();
        return;
    }

    // Render a display-ordered copy; state.players[].hand keeps acquisition order.
    const displayHand = sortHandForDisplay(player.hand);
    const handIds = displayHand.map(function (c) {
        return c.instanceId;
    });
    // Keyed on the display order so an unchanged hand (even if the state array
    // itself is reordered) never rebuilds the DOM or replays deal animations.
    const handKey = getViewerIndex(state) + ':' + handIds.join(',');

    if (handKey === lastHandKey) {
        return;
    }

    const newCardIds = new Set();
    if (getViewerIndex(state) === lastHandPlayerIndex) {
        handIds.forEach(function (id) {
            if (!lastHandInstanceIds.has(id)) {
                newCardIds.add(id);
            }
        });
    }

    dom.playerHand.innerHTML = '';

    const turnPhase = state.turnPhase;
    const nopeActive = state.nopeWindowActive;
    const modalActive = state.activeModal !== null;
    const canPlay = turnPhase === 'action' && !nopeActive && !modalActive;

    displayHand.forEach(function (card, index) {
        const cardEl = renderCard(card, {
            clickable: canPlay,
            disabled: !canPlay,
            onClick: function (clickedCard) {
                if (window.Events && typeof window.Events.handleCardClick === 'function') {
                    window.Events.handleCardClick(clickedCard.instanceId);
                }
            }
        });

        const totalCards = displayHand.length;
        const maxRotation = 15;
        const rotation =
            totalCards > 1
                ? (index - (totalCards - 1) / 2) * (maxRotation / Math.max(totalCards - 1, 1))
                : 0;
        cardEl.style.transform = 'rotate(' + rotation + 'deg)';

        if (state.lastDrawnCardId && card.instanceId === state.lastDrawnCardId) {
            cardEl.classList.add('card--slide-to-hand');
            cardEl.classList.add('card--deal-in');
        }

        if (newCardIds.has(card.instanceId)) {
            cardEl.classList.add('card--slide-to-hand');
            cardEl.classList.add('card--deal-in');
        }

        dom.playerHand.appendChild(cardEl);
    });

    if (player.hand.length === 0) {
        const emptyMsg = document.createElement('p');
        emptyMsg.className = 'hand-empty';
        emptyMsg.textContent = 'No cards in hand — draw to end your turn';
        dom.playerHand.appendChild(emptyMsg);
    }

    lastHandKey = handKey;
    lastHandPlayerIndex = getViewerIndex(state);
    lastHandInstanceIds = new Set(handIds);
}

function renderLog(state) {
    if (!dom.actionLog) return;

    // Rebuilt with the log: a close button inside the drawer (#163), so the
    // log can be dismissed from within its own panel. DOM building stays here.
    dom.actionLog.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'log-drawer-header';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'log-close';
    closeBtn.className = 'log-close';
    closeBtn.setAttribute('aria-label', 'Close action log');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', function () {
        setLogDrawer(false);
    });

    header.appendChild(closeBtn);
    dom.actionLog.appendChild(header);

    const log = state.actionLog || [];
    const recentEntries = log.slice(-50);

    recentEntries.forEach(function (entry) {
        const logEl = document.createElement('div');
        logEl.className = 'log-entry';

        const time = entry.timestamp
            ? new Date(entry.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit'
              })
            : '';

        const playerLabel = entry.playerName ? '[' + entry.playerName + '] ' : '';

        logEl.textContent = time + ' ' + playerLabel + (entry.description || '');
        dom.actionLog.appendChild(logEl);
    });

    dom.actionLog.scrollTop = dom.actionLog.scrollHeight;
}

function updateActionButtons(state) {
    const player = state.players[state.currentPlayerIndex];
    if (!player) return;

    const isCurrentPlayerHuman = player.isHuman;
    const phase = state.turnPhase;
    const nopeActive = state.nopeWindowActive;
    const modalActive = state.activeModal !== null;

    if (dom.drawBtn) {
        const isMyTurn = viewerPlayerId === null || state.currentPlayerIndex === viewerPlayerId;
        const canDraw =
            isCurrentPlayerHuman && isMyTurn && phase === 'action' && !nopeActive && !modalActive;
        dom.drawBtn.disabled = !canDraw;

        if (canDraw) {
            dom.drawBtn.classList.add('draw-btn--pulse');
        } else {
            dom.drawBtn.classList.remove('draw-btn--pulse');
        }
    }

    if (dom.endTurnBtn) {
        const canEndTurn =
            isCurrentPlayerHuman && phase === 'action' && !nopeActive && !modalActive;
        dom.endTurnBtn.disabled = !canEndTurn;
    }
}

// The toggle's on/off affordance: the label flips between the closed (▸) and
// open (✕) glyphs, and the class/aria state follows the same boolean.
const LOG_TOGGLE_LABELS = Object.freeze({
    closed: 'Log ▸',
    open: 'Log ✕'
});

/**
 * Map the drawer's open state to everything the toggle button shows.
 * @param {boolean} open - Whether the log drawer is open
 * @returns {{label: string, active: boolean, ariaExpanded: string, ariaPressed: string}}
 */
function getLogToggleState(open) {
    const isOpen = Boolean(open);
    return {
        label: isOpen ? LOG_TOGGLE_LABELS.open : LOG_TOGGLE_LABELS.closed,
        active: isOpen,
        ariaExpanded: String(isOpen),
        ariaPressed: String(isOpen)
    };
}

function setLogDrawer(open) {
    if (!dom.actionLog || !dom.logToggle) return;

    const toggleState = getLogToggleState(open);

    dom.actionLog.classList.toggle('action-log--open', toggleState.active);
    // clip-path makes the header a stacking context, which would trap the
    // toggle's z-index below the open drawer (#163); drop the clip while open.
    if (dom.gameHeader) {
        dom.gameHeader.classList.toggle('game-header--drawer-open', toggleState.active);
    }
    dom.logToggle.classList.toggle('log-toggle--active', toggleState.active);
    dom.logToggle.setAttribute('aria-expanded', toggleState.ariaExpanded);
    dom.logToggle.setAttribute('aria-pressed', toggleState.ariaPressed);
    dom.logToggle.textContent = toggleState.label;
}

function toggleLogDrawer() {
    if (!dom.actionLog) return;
    setLogDrawer(!dom.actionLog.classList.contains('action-log--open'));
}

const SOUND_TOGGLE_LABELS = Object.freeze({
    on: 'Sound',
    muted: 'Muted'
});

/**
 * Map the sound manager's mute state to everything the toggle shows.
 * @param {boolean} muted - Whether sound is muted
 * @returns {{label: string, active: boolean, ariaPressed: string, title: string}}
 */
function getSoundToggleState(muted) {
    const isMuted = Boolean(muted);
    return {
        label: isMuted ? SOUND_TOGGLE_LABELS.muted : SOUND_TOGGLE_LABELS.on,
        active: isMuted,
        ariaPressed: String(isMuted),
        title: isMuted ? 'Unmute sound effects' : 'Mute sound effects'
    };
}

function syncSoundToggle() {
    if (!dom.soundToggle) return;

    const toggleState = getSoundToggleState(Sound.isMuted());
    dom.soundToggle.classList.toggle('sound-toggle--active', toggleState.active);
    dom.soundToggle.setAttribute('aria-pressed', toggleState.ariaPressed);
    dom.soundToggle.setAttribute('aria-label', toggleState.title);
    dom.soundToggle.title = toggleState.title;
    dom.soundToggle.textContent = toggleState.label;
}

function handleSoundToggleClick() {
    Sound.setMuted(!Sound.isMuted());
    syncSoundToggle();
}

function createSoundToggle() {
    const header = document.querySelector('.game-header');
    if (!header) return null;

    const button = document.createElement('button');
    button.id = 'sound-toggle';
    button.className = 'sound-toggle';
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    header.appendChild(button);
    return button;
}

function ensureSoundToggle() {
    dom.soundToggle = dom.soundToggle || document.getElementById('sound-toggle');
    if (!dom.soundToggle) {
        dom.soundToggle = createSoundToggle();
    }
    if (!dom.soundToggle) return;

    if (!soundToggleBound) {
        dom.soundToggle.addEventListener('click', handleSoundToggleClick);
        soundToggleBound = true;
    }
    syncSoundToggle();
}

function renderModals(state) {
    const activeModal = state.activeModal;
    const allModals = [
        'peek-modal',
        'defuse-modal',
        'favor-target-modal',
        'favor-give-modal',
        'combo-modal',
        'nope-modal',
        'three-kind-modal',
        'discard-browser-modal'
    ];

    allModals.forEach(function (modalId) {
        const el = document.getElementById(modalId);
        if (el && el.classList.contains('modal--active') && modalId !== activeModal) {
            el.classList.remove('modal--active');
            el.setAttribute('aria-hidden', 'true');
        }
    });

    if (activeModal && allModals.indexOf(activeModal) !== -1) {
        const el = document.getElementById(activeModal);
        if (el) {
            el.classList.add('modal--active');
            el.setAttribute('aria-hidden', 'false');
        }

        switch (activeModal) {
            case 'peek-modal':
                renderPeekModal(state);
                break;
            case 'defuse-modal':
                renderDefuseModal(state);
                break;
            case 'favor-target-modal':
                renderFavorTargetModal(state);
                break;
            case 'favor-give-modal':
                renderFavorGiveModal(state);
                break;
            case 'combo-modal':
                renderComboModal(state);
                break;
            case 'nope-modal':
                renderNopeModal(state);
                break;
            case 'three-kind-modal':
                renderThreeKindModal(state);
                break;
            case 'discard-browser-modal':
                renderDiscardBrowserModal(state);
                break;
        }
    }
}

function renderPeekModal(state) {
    if (!dom.peekCards) return;
    dom.peekCards.innerHTML = '';

    const cards = (state.modalData && state.modalData.peekedCards) || [];
    cards.forEach(function (card) {
        const cardEl = renderCard(card, {disabled: true, variant: 'face'});
        dom.peekCards.appendChild(cardEl);
    });
}

function renderDefuseModal(state) {
    if (!dom.defuseDeckPicker) return;
    dom.defuseDeckPicker.innerHTML = '';

    const deckSize = state.drawPile.length;

    const label = document.createElement('p');
    label.textContent = 'Choose where to place the Exploding Kitten:';
    dom.defuseDeckPicker.appendChild(label);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.id = 'defuse-position-slider';
    // Position counts cards from the top: 0 = top (drawn next), deckSize = bottom.
    slider.min = '0';
    slider.max = String(deckSize);
    slider.value = String(Math.floor(deckSize / 2));
    slider.className = 'slider';
    dom.defuseDeckPicker.appendChild(slider);

    const endLabels = document.createElement('div');
    endLabels.className = 'slider-end-labels';

    const topLabel = document.createElement('span');
    topLabel.className = 'slider-end-label';
    topLabel.textContent = 'Top — drawn next';
    endLabels.appendChild(topLabel);

    const bottomLabel = document.createElement('span');
    bottomLabel.className = 'slider-end-label';
    bottomLabel.textContent = 'Bottom — drawn last';
    endLabels.appendChild(bottomLabel);

    dom.defuseDeckPicker.appendChild(endLabels);

    const valueDisplay = document.createElement('span');
    valueDisplay.className = 'slider-value defuse-readout';
    function describePosition(value) {
        const cardsAfter = parseInt(value, 10);
        return (
            'The Exploding Kitten will be drawn after ' +
            cardsAfter +
            (cardsAfter === 1 ? ' card' : ' cards')
        );
    }
    valueDisplay.textContent = describePosition(slider.value);
    slider.addEventListener('input', function () {
        valueDisplay.textContent = describePosition(slider.value);
    });
    dom.defuseDeckPicker.appendChild(valueDisplay);

    dom.defusePositionSlider = slider;
}

function renderFavorTargetModal(state) {
    if (!dom.favorTargetList) return;
    dom.favorTargetList.innerHTML = '';

    const data = state.modalData || {};
    const playerId = data.playerId;
    const alivePlayers = (state.players || []).filter(function (p) {
        return p.isAlive && p.id !== playerId;
    });

    alivePlayers.forEach(function (player) {
        const btn = document.createElement('button');
        btn.className = 'btn btn--secondary target-btn';
        btn.textContent = player.name + ' (' + player.hand.length + ' cards)';
        btn.dataset.playerId = player.id;
        btn.addEventListener('click', function () {
            if (window.Events && typeof window.Events.handleTargetSelect === 'function') {
                window.Events.handleTargetSelect(player.id);
            }
        });
        dom.favorTargetList.appendChild(btn);
    });

    if (alivePlayers.length === 0) {
        const msg = document.createElement('p');
        msg.textContent = 'No players available to target.';
        dom.favorTargetList.appendChild(msg);
    }
}

function renderFavorGiveModal(state) {
    if (!dom.favorGiveCards) return;
    dom.favorGiveCards.innerHTML = '';

    const data = state.modalData || {};
    const targetPlayerId = data.targetPlayerId;
    const targetPlayer = targetPlayerId !== undefined ? state.players[targetPlayerId] : null;

    if (!targetPlayer) {
        const msg = document.createElement('p');
        msg.textContent = 'No player found.';
        dom.favorGiveCards.appendChild(msg);
        return;
    }

    const titleEl = document.getElementById('favor-give-title');
    if (titleEl) {
        titleEl.textContent = targetPlayer.name + ': Choose a Card to Give';
    }

    targetPlayer.hand.forEach(function (card) {
        const cardEl = renderCard(card, {
            clickable: true,
            variant: 'face',
            onClick: function (clickedCard) {
                if (window.Events && typeof window.Events.handleFavorGive === 'function') {
                    window.Events.handleFavorGive(clickedCard.instanceId);
                }
            }
        });
        dom.favorGiveCards.appendChild(cardEl);
    });

    if (targetPlayer.hand.length === 0) {
        const emptyMsg = document.createElement('p');
        emptyMsg.textContent = 'No cards to give.';
        dom.favorGiveCards.appendChild(emptyMsg);
    }
}

function renderComboModal(state) {
    if (!dom.comboCardSelector) return;
    dom.comboCardSelector.innerHTML = '';

    const player = state.players[state.currentPlayerIndex];
    if (!player) return;

    const catCards = sortHandForDisplay(
        player.hand.filter(function (c) {
            return c.cornerIcon;
        })
    );

    catCards.forEach(function (card) {
        const cardEl = renderCard(card, {
            clickable: true,
            variant: 'face',
            onClick: function (clickedCard) {
                cardEl.classList.toggle('card--selected');
                if (window.Events && typeof window.Events.handleComboCardToggle === 'function') {
                    window.Events.handleComboCardToggle(clickedCard.instanceId);
                }
            }
        });
        dom.comboCardSelector.appendChild(cardEl);
    });

    if (catCards.length === 0) {
        const msg = document.createElement('p');
        msg.textContent = 'No cat cards available for combos.';
        dom.comboCardSelector.appendChild(msg);
    }
}

function renderNopeModal(state) {
    const data = state.modalData || {};
    const nopeStack = data.nopeStack || [];
    const pendingAction = data.pendingAction || {};
    const eligiblePlayers = data.eligiblePlayers || [];

    const titleEl = getModalTitleTextElement('nope-title');
    if (titleEl) {
        const nopeCount = nopeStack.length;
        const status = nopeCount % 2 === 1 ? 'CANCELLED' : 'PROCEEDS';
        titleEl.textContent =
            nopeCount > 0
                ? 'Nope Stack: ' + nopeCount + ' (' + status + ')'
                : 'Do you want to Nope?';
    }

    const descEl = document.querySelector('#nope-modal .modal-description');
    if (descEl) {
        descEl.textContent = pendingAction.description
            ? 'Action: ' + pendingAction.description
            : 'Another player played a card. Do you want to cancel it?';
    }

    const countdownEl = document.getElementById('nope-countdown');
    if (countdownEl) {
        const countdown = data.nopeCountdown;
        if (countdown !== null && countdown !== undefined) {
            countdownEl.textContent = countdown + 's';
            countdownEl.style.display = 'block';
        } else {
            countdownEl.textContent = '';
            countdownEl.style.display = 'none';
        }
    }

    const canNope =
        data.youCanNope !== undefined ? !!data.youCanNope : eligiblePlayers.some((p) => p.isHuman);
    const nopeYesBtn = document.getElementById('nope-yes-btn');
    if (nopeYesBtn) {
        if (canNope) {
            nopeYesBtn.disabled = false;
            nopeYesBtn.classList.remove('btn--disabled');
            nopeYesBtn.textContent = 'Nope!';
        } else {
            nopeYesBtn.disabled = true;
            nopeYesBtn.classList.add('btn--disabled');
            nopeYesBtn.textContent = 'No Nope Card';
        }
    }
}

function renderThreeKindModal(state) {
    if (!dom.cardNameSelect) return;
    dom.cardNameSelect.innerHTML = '';

    const stealableTypes = [
        'exploding_kitten',
        'defuse',
        'nope',
        'attack',
        'skip',
        'favor',
        'shuffle',
        'see_the_future',
        'tacocat',
        'cattermelon',
        'hairy_potato_cat',
        'beard_cat',
        'rainbow_cat'
    ];

    stealableTypes.forEach(function (type) {
        const cardDef = CARD_TYPES[type];
        if (cardDef) {
            const option = document.createElement('option');
            option.value = type;
            option.textContent = cardDef.name;
            dom.cardNameSelect.appendChild(option);
        }
    });

    ensureThreeKindPreview();
    renderThreeKindPreview(dom.cardNameSelect.value || stealableTypes[0]);
}

function ensureThreeKindPreview() {
    if (document.getElementById('card-name-preview')) return;

    const select = dom.cardNameSelect;
    const previewEl = document.createElement('div');
    previewEl.id = 'card-name-preview';
    previewEl.className = 'card-name-preview';
    select.parentNode.insertBefore(previewEl, select.nextSibling);

    select.addEventListener('change', function () {
        renderThreeKindPreview(select.value);
    });
}

function renderThreeKindPreview(type) {
    const previewEl = document.getElementById('card-name-preview');
    if (!previewEl) return;

    previewEl.textContent = '';
    const assets = ASSETS.cards[type];
    const cardDef = CARD_TYPES[type];
    if (!assets) return;

    const img = createCardImage(assets.icon, cardDef ? cardDef.name : type);
    if (img) previewEl.appendChild(img);
}

function renderDiscardBrowserModal(state) {
    if (!dom.discardCards) return;
    dom.discardCards.innerHTML = '';

    const discardPile = state.discardPile || [];

    const reversed = discardPile.slice().reverse();
    reversed.forEach(function (card) {
        const cardEl = renderCard(card, {
            clickable: true,
            variant: 'face',
            onClick: function (clickedCard) {
                if (window.Events && typeof window.Events.handleDiscardPick === 'function') {
                    window.Events.handleDiscardPick(clickedCard.instanceId);
                }
            }
        });
        dom.discardCards.appendChild(cardEl);
    });

    if (discardPile.length === 0) {
        const msg = document.createElement('p');
        msg.textContent = 'Discard pile is empty.';
        dom.discardCards.appendChild(msg);
    }
}

function playGameOverSound(state, winner) {
    if (gameOverSoundPlayed) return;
    gameOverSoundPlayed = true;

    if (winner && winner.isHuman) {
        Sound.play('win');
        return;
    }

    const humanEliminated = (state.players || []).some(function (player) {
        return player.isHuman && player.stats && player.stats.timesEliminated > 0;
    });
    if (!humanEliminated) {
        Sound.play('lose');
    }
}

function renderGameOver(state) {
    const enteringGameOver =
        dom.gameOverScreen && !dom.gameOverScreen.classList.contains('screen--active');
    if (dom.gameScreen) dom.gameScreen.classList.remove('screen--active');
    if (dom.gameOverScreen) dom.gameOverScreen.classList.add('screen--active');
    if (enteringGameOver) {
        // Issue #220: the game-over screen is a normal-flow page; start it at
        // the top rather than at the game screen's scroll offset (#201 quirk).
        window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    }

    const alivePlayers = (state.players || []).filter(function (p) {
        return p.isAlive;
    });
    const winner = alivePlayers.length === 1 ? alivePlayers[0] : null;

    playGameOverSound(state, winner);

    if (dom.winnerText) {
        if (winner) {
            dom.winnerText.textContent = '🏆 ' + winner.name + ' wins!';
        } else {
            dom.winnerText.textContent = 'Game Over!';
        }
    }

    renderStats(state);
}

function renderStats(state) {
    if (!dom.statsContainer) return;
    dom.statsContainer.innerHTML = '';

    const players = state.players || [];

    players.forEach(function (player) {
        const card = document.createElement('div');
        card.className = 'stats-card';
        card.dataset.playerId = player.id;
        if (player.isAlive) {
            card.classList.add('stats-card--winner');
        }

        const header = document.createElement('div');
        header.className = 'stats-card__header';
        const avatar = createAvatarImage(player, 'avatar--stats');
        if (avatar) header.appendChild(avatar);
        const nameSpan = document.createElement('span');
        nameSpan.className = 'stats-card__name';
        nameSpan.textContent =
            player.name + (player.isAI ? ' 🤖' : '') + (player.isAlive ? ' 🏆' : ' 💀');
        header.appendChild(nameSpan);
        card.appendChild(header);

        const grid = document.createElement('div');
        grid.className = 'stats-card__grid';

        const stats = player.stats || {};
        const statItems = [
            {label: 'Cards Played', value: stats.cardsPlayed || 0, icon: '🎴'},
            {label: 'Cards Drawn', value: stats.cardsDrawn || 0, icon: '🃏'},
            {label: 'Combos Used', value: stats.combosUsed || 0, icon: '⚡'},
            {label: 'Nopes Played', value: stats.nopesPlayed || 0, icon: '🚫'},
            {label: 'Eliminated', value: stats.timesEliminated || 0, icon: '💥'}
        ];

        statItems.forEach(function (item) {
            const statEl = document.createElement('div');
            statEl.className = 'stats-card__item';

            const iconEl = document.createElement('span');
            iconEl.className = 'stats-card__icon';
            iconEl.textContent = item.icon;
            statEl.appendChild(iconEl);

            const valueEl = document.createElement('span');
            valueEl.className = 'stats-card__value';
            valueEl.textContent = String(item.value);
            statEl.appendChild(valueEl);

            const labelEl = document.createElement('span');
            labelEl.className = 'stats-card__label';
            labelEl.textContent = item.label;
            statEl.appendChild(labelEl);

            grid.appendChild(statEl);
        });

        card.appendChild(grid);
        dom.statsContainer.appendChild(card);
    });
}

function init() {
    cacheDOM();
    // Titles are static in index.html; the pixel icons come from the manifest.
    renderModalTitleIcons();
    if (dom.logToggle) {
        dom.logToggle.addEventListener('click', toggleLogDrawer);
    }
    ensureSoundToggle();
    // Sync the resting (closed) label/aria with the initial drawer state.
    setLogDrawer(false);
    renderDeckBack();
    renderTableBackground();
    GameState.subscribe(render);
    debug('[Module 10] Subscribed to GameState changes');
}

function getDefusePosition() {
    if (dom.defusePositionSlider) {
        return parseInt(dom.defusePositionSlider.value, 10);
    }
    return 0;
}

function getSelectedComboCards() {
    if (!dom.comboCardSelector) return [];
    const selected = dom.comboCardSelector.querySelectorAll('.card--selected');
    return Array.from(selected)
        .map(function (el) {
            return el.dataset.instanceId;
        })
        .filter(Boolean);
}

function getSelectedCardName() {
    if (dom.cardNameSelect) {
        return dom.cardNameSelect.value;
    }
    return '';
}

function forceRender() {
    render(GameState.getState());
}

const UIRenderer = Object.freeze({
    init: init,
    render: render,
    renderCard: renderCard,
    renderCardBack: renderCardBack,
    forceRender: forceRender,
    getDefusePosition: getDefusePosition,
    getOpponents: getOpponents,
    setViewerPlayerId: setViewerPlayerId,
    toggleLogDrawer: toggleLogDrawer,
    getSelectedComboCards: getSelectedComboCards,
    getSelectedCardName: getSelectedCardName,
    playEffect: playEffect
});

export {
    UIRenderer,
    effectScale,
    effectStyle,
    getOpponents,
    getLogToggleState,
    playerAvatarIndex,
    sortHandForDisplay
};
