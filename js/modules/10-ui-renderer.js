/**
 * Module 10: UI Renderer
 *
 * Renders game state to DOM via observer pattern:
 * - Subscribes to GameState changes for reactive updates
 * - Renders game board: deck, discard, opponents, hand, log
 * - Card rendering from the asset manifest (no emoji, integer pixel scaling)
 * - Opponent panels with card counts and status
 * - Action log with formatted entries
 * - Modal management driven by gameState.activeModal
 * - Action button state management (draw/end turn)
 *
 * @module UIRenderer
 * @requires Modules 1, 3 (Constants, GameState)
 * @exports {Object} UIRenderer with rendering methods
 */

import {CARD_TYPES, debug} from './01-constants.js';
import ASSETS from './00-assets.js';
import {GameState} from './03-game-state.js';
// Events is imported at runtime via window.Events to avoid circular
// dependency issues during module initialization. The Events module
// (12-events.js) calls UIRenderer methods, and UIRenderer calls Events
// methods — both only at runtime (in event handlers), never at module
// evaluation time.

debug('[Module 10: UI Renderer] Loading...');

// ========== DOM REFERENCES ==========

let dom = {};

// ========== ANIMATION TRACKING ==========
// Track state between renders to detect new cards and preserve animated elements
let lastDiscardTopInstanceId = null;
let lastHandKey = '';
let lastHandPlayerIndex = -1;
let lastHandInstanceIds = new Set();
let lastOpponentSignature = '';

/**
 * Cache DOM element references for performance.
 * @private
 */
function cacheDOM() {
    dom = {
        // Screens
        setupScreen: document.getElementById('setup-screen'),
        gameScreen: document.getElementById('game-screen'),
        gameOverScreen: document.getElementById('game-over-screen'),

        // Game header
        deckCount: document.getElementById('deck-count'),
        currentPlayerName: document.getElementById('current-player-name'),
        attackTurnCounter: document.getElementById('attack-turn-counter'),
        discardPile: document.getElementById('discard-pile'),
        discardLabel: document.getElementById('discard-label'),

        // Game board
        opponentsArea: document.getElementById('opponents-area'),
        actionLog: document.getElementById('action-log'),

        // Game footer
        playerHand: document.getElementById('player-hand'),
        drawBtn: document.getElementById('draw-btn'),
        endTurnBtn: document.getElementById('end-turn-btn'),

        // Game over
        winnerText: document.getElementById('winner-text'),
        statsContainer: document.getElementById('stats-container'),

        // Modals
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

// ========== CARD RENDERING ==========

/**
 * Short two-letter corner pip per card type, shown in the pixel font.
 * Purely a DOM concern — the data model keeps its emoji in module 01.
 * @type {Object<string, string>}
 */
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

/**
 * Short type abbreviation for the corner pips.
 * @param {string} cardType - Card type id
 * @returns {string} Two-letter abbreviation, or '' for unknown types
 * @private
 */
function getCardAbbreviation(cardType) {
    return CARD_ABBREVIATIONS[cardType] || '';
}

/**
 * Create one card art <img> from a manifest entry (icon or face).
 * The width/height attributes carry the base size; CSS picks the integer
 * display scale, so replacing the placeholder art needs no code change.
 * @param {{src: string, width: number, height: number}} asset - Manifest entry
 * @param {string} alt - Accessible name (card name, or "Card back")
 * @returns {HTMLImageElement|null} Image element, or null without art
 * @private
 */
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

/**
 * Map card type to CSS class suffix.
 * @private
 */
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

/**
 * Create a card DOM element.
 * @param {Object} card - Card instance { instanceId, type, name, cornerIcon }
 * @param {Object} [options] - Rendering options
 * @param {boolean} [options.clickable=false] - Add click handler
 * @param {boolean} [options.selected=false] - Show as selected
 * @param {boolean} [options.disabled=false] - Show as disabled
 * @param {boolean} [options.showCorner=true] - Show corner pips
 * @param {string} [options.variant='icon'] - Manifest art: 'icon' (small) or 'face' (large)
 * @param {Function} [options.onClick] - Click callback
 * @returns {HTMLElement} Card div element
 */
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
    // Large cards leave room for the 80×112 face plus the name.
    if (variant === 'face') cardEl.classList.add('card--large');

    // Card art from the asset manifest
    const assets = ASSETS.cards[card.type];
    if (assets) {
        const img = createCardImage(assets[variant], card.name || card.type);
        if (img) cardEl.appendChild(img);
    }

    // Name
    const nameEl = document.createElement('span');
    nameEl.className = 'card-name';
    nameEl.textContent = card.name || card.type || 'Unknown';
    cardEl.appendChild(nameEl);

    // Corner pips — the type abbreviation, never an emoji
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

    // Click handler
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

/**
 * Create a face-down card back element.
 * @returns {HTMLElement} Card back div
 */
function renderCardBack() {
    const el = document.createElement('div');
    el.classList.add('card');
    el.classList.add('card-back');
    const img = createCardImage(ASSETS.back, 'Card back');
    if (img) el.appendChild(img);
    return el;
}

/**
 * Swap the static glyph in the deck pile for the manifest card back.
 * Runs once at init; the deck pile markup itself is static HTML.
 * @private
 */
function renderDeckBack() {
    const pile = document.querySelector('.deck-pile');
    if (!pile) return;

    const slot = pile.querySelector('.card-back');
    if (!slot || slot.querySelector('img')) return;

    slot.textContent = '';
    const img = createCardImage(ASSETS.back, 'Card back');
    if (img) slot.appendChild(img);
}

/**
 * Paint the table texture behind the game screen from the manifest.
 * The tile's displayed scale and pixelated rendering are CSS rules, so new
 * table art only needs to keep the 64×64 base size (or update ASSETS.table).
 * @private
 */
function renderTableBackground() {
    if (!dom.gameScreen) return;
    dom.gameScreen.style.backgroundImage = `url(${ASSETS.table.src})`;
}

// ========== GAME SCREEN RENDERING ==========

/**
 * Main render function — called on every state change.
 * Dispatches to sub-renderers based on game phase.
 * @param {Object} state - Current game state
 */
function render(state) {
    if (!state) return;

    // Game over phase
    if (state.gamePhase === 'game-over') {
        renderGameOver(state);
        return;
    }

    // Only render game screen if active
    if (state.gamePhase === 'active' || state.gamePhase === 'setup') {
        renderGameScreen(state);
    }

    // Handle modals (driven by activeModal)
    renderModals(state);
}

/**
 * Render the complete game screen.
 * @private
 */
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

/**
 * Update current player name display.
 * @private
 */
function updateCurrentPlayerName(state) {
    if (dom.currentPlayerName) {
        const player = state.players[state.currentPlayerIndex];
        dom.currentPlayerName.textContent = player ? player.name + "'s Turn" : 'Waiting...';
    }
}

/**
 * Render the attack turn counter indicator.
 * Shows "⚔️ N turns remaining" when attackTurnsRemaining > 0,
 * color-coded: red for 3+, yellow for 2, green for 1.
 * Hidden when attackTurnsRemaining is 0.
 * @private
 */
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

/**
 * Render deck count info.
 * @private
 */
function renderDeckInfo(state) {
    if (dom.deckCount) {
        dom.deckCount.textContent = state.drawPile.length;
    }
}

/**
 * Render discard pile (top card).
 * Skips re-render when the top card hasn't changed, preserving any running
 * CSS animation on the existing element.
 * @private
 */
function renderDiscardPile(state) {
    if (!dom.discardPile) return;

    // Update discard label with count badge
    if (dom.discardLabel) {
        dom.discardLabel.textContent = 'Discard (' + state.discardPile.length + ')';
    }

    const topCard =
        state.discardPile.length > 0 ? state.discardPile[state.discardPile.length - 1] : null;

    // Skip card re-render if the top card hasn't changed
    if (topCard && topCard.instanceId === lastDiscardTopInstanceId) {
        return;
    }

    // Top card changed (or pile emptied) — full re-render
    dom.discardPile.innerHTML = '';

    if (topCard) {
        const cardEl = renderCard(topCard, {disabled: true});

        // Trigger slide-to-discard animation on the most recently played card
        if (state.lastPlayedCardId && topCard.instanceId === state.lastPlayedCardId) {
            cardEl.classList.add('card--slide-to-discard');
        }

        // Animate the card sliding into the discard pile
        cardEl.classList.add('card--slide-to-discard');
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

/**
 * Populate an opponent panel's inner content (name, card count, status).
 * @private
 * @param {HTMLElement} panel - The panel element to populate
 * @param {Object} player - Player object
 */
function populateOpponentPanel(panel, player) {
    panel.innerHTML = '';

    // Player name
    const nameEl = document.createElement('div');
    nameEl.className = 'opponent-name';
    nameEl.textContent = player.name + (player.isAI ? ' 🤖' : '');
    if (!player.isAlive) {
        nameEl.textContent += ' 💀';
    }
    panel.appendChild(nameEl);

    // Card count (face-down cards) — one manifest back at 1×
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

    // Status indicator
    if (!player.isAlive) {
        const status = document.createElement('div');
        status.className = 'opponent-status opponent-status--dead';
        status.textContent = 'Exploded';
        panel.appendChild(status);
    }

    // Brief stats summary
    const stats = player.stats || {};
    const statsEl = document.createElement('div');
    statsEl.className = 'opponent-stats';
    statsEl.textContent =
        '🎴 ' +
        (stats.cardsPlayed || 0) +
        '  🃏 ' +
        (stats.cardsDrawn || 0) +
        '  🚫 ' +
        (stats.nopesPlayed || 0);
    panel.appendChild(statsEl);
}

/**
 * Render opponent panels.
 * Updates existing panels in-place when the opponent set hasn't changed,
 * preserving DOM elements so CSS transitions (e.g. fade-out on elimination)
 * can play. Falls back to full rebuild when the opponent set changes.
 * @private
 */
function renderOpponents(state) {
    if (!dom.opponentsArea) return;

    const currentPlayerId = state.currentPlayerIndex;

    // Build list of opponent players (exclude current player)
    const opponentPlayers = [];
    state.players.forEach(function (player, index) {
        if (index !== currentPlayerId) {
            opponentPlayers.push(player);
        }
    });

    // Build a signature to detect changes
    const signature = opponentPlayers
        .map(function (p) {
            return p.id + ':' + p.isAlive + ':' + p.hand.length + ':' + p.name;
        })
        .join('|');

    // Skip re-render entirely if nothing changed
    if (signature === lastOpponentSignature) {
        return;
    }

    // Get existing panels keyed by player ID
    const existingPanels = {};
    Array.from(dom.opponentsArea.querySelectorAll('.opponent-panel')).forEach(function (panel) {
        existingPanels[panel.dataset.playerId] = panel;
    });

    // Check if the set of opponent IDs matches existing panels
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
        // Update in-place — preserve elements for CSS transitions
        opponentPlayers.forEach(function (player) {
            const panel = existingPanels[String(player.id)];

            // Update dead/alive classes
            if (!player.isAlive) {
                if (!panel.classList.contains('opponent-panel--dead')) {
                    panel.classList.add('opponent-panel--dead');
                    panel.classList.add('opponent-panel--eliminated');
                }
            } else {
                panel.classList.remove('opponent-panel--dead');
                panel.classList.remove('opponent-panel--eliminated');
            }

            populateOpponentPanel(panel, player);
            // Re-append to maintain correct order
            dom.opponentsArea.appendChild(panel);
        });
    } else {
        // Full rebuild — opponent set changed
        dom.opponentsArea.innerHTML = '';
        opponentPlayers.forEach(function (player) {
            const panel = document.createElement('div');
            panel.className = 'opponent-panel';
            panel.dataset.playerId = player.id;

            if (!player.isAlive) {
                panel.classList.add('opponent-panel--dead');
                panel.classList.add('opponent-panel--eliminated');
            }

            populateOpponentPanel(panel, player);
            dom.opponentsArea.appendChild(panel);
        });
    }

    lastOpponentSignature = signature;
}

/**
 * Render current player's hand.
 * Skips re-render when the hand content hasn't changed, preserving any
 * running CSS animation on existing card elements. New cards (drawn)
 * receive the `card--slide-to-hand` animation class.
 * @private
 */
function renderPlayerHand(state) {
    if (!dom.playerHand) return;

    const player = state.players[state.currentPlayerIndex];
    if (!player || !player.isAlive) {
        if (dom.playerHand.children.length > 0) {
            dom.playerHand.innerHTML = '';
        }
        lastHandKey = '';
        lastHandPlayerIndex = -1;
        lastHandInstanceIds = new Set();
        return;
    }

    // If current player is AI, don't render their cards face-up
    // Show a waiting message instead
    if (player.isAI) {
        const existing = dom.playerHand.querySelector('.hand-empty');
        if (existing && existing.textContent.indexOf('thinking') !== -1) {
            return; // Already showing AI thinking message
        }
        dom.playerHand.innerHTML = '';
        const waitMsg = document.createElement('p');
        waitMsg.className = 'hand-empty';
        waitMsg.textContent = '🤖 ' + player.name + ' is thinking...';
        dom.playerHand.appendChild(waitMsg);
        lastHandKey = 'ai:' + state.currentPlayerIndex;
        lastHandPlayerIndex = state.currentPlayerIndex;
        lastHandInstanceIds = new Set();
        return;
    }

    // Build hand signature for change detection
    const handIds = player.hand.map(function (c) {
        return c.instanceId;
    });
    const handKey = state.currentPlayerIndex + ':' + handIds.join(',');

    // Skip re-render if hand content hasn't changed
    if (handKey === lastHandKey) {
        return;
    }

    // Determine which cards are newly drawn (same player, new instanceId)
    const newCardIds = new Set();
    if (state.currentPlayerIndex === lastHandPlayerIndex) {
        handIds.forEach(function (id) {
            if (!lastHandInstanceIds.has(id)) {
                newCardIds.add(id);
            }
        });
    }

    // Full re-render
    dom.playerHand.innerHTML = '';

    const turnPhase = state.turnPhase;
    const nopeActive = state.nopeWindowActive;
    const modalActive = state.activeModal !== null;
    const canPlay = turnPhase === 'action' && !nopeActive && !modalActive;

    player.hand.forEach(function (card, index) {
        const cardEl = renderCard(card, {
            clickable: canPlay,
            disabled: !canPlay,
            onClick: function (clickedCard) {
                // Delegate to event handler if available
                if (window.Events && typeof window.Events.handleCardClick === 'function') {
                    window.Events.handleCardClick(clickedCard.instanceId);
                }
            }
        });

        // Fan effect — slight rotation per card
        const totalCards = player.hand.length;
        const maxRotation = 15;
        const rotation =
            totalCards > 1
                ? (index - (totalCards - 1) / 2) * (maxRotation / Math.max(totalCards - 1, 1))
                : 0;
        cardEl.style.transform = 'rotate(' + rotation + 'deg)';

        // Trigger slide-to-hand animation on the most recently drawn card
        if (state.lastDrawnCardId && card.instanceId === state.lastDrawnCardId) {
            cardEl.classList.add('card--slide-to-hand');
        }

        // Animate newly drawn card sliding from deck to hand
        if (newCardIds.has(card.instanceId)) {
            cardEl.classList.add('card--slide-to-hand');
        }

        dom.playerHand.appendChild(cardEl);
    });

    // If hand is empty, show message
    if (player.hand.length === 0) {
        const emptyMsg = document.createElement('p');
        emptyMsg.className = 'hand-empty';
        emptyMsg.textContent = 'No cards in hand — draw to end your turn';
        dom.playerHand.appendChild(emptyMsg);
    }

    lastHandKey = handKey;
    lastHandPlayerIndex = state.currentPlayerIndex;
    lastHandInstanceIds = new Set(handIds);
}

/**
 * Render action log (last 50 entries).
 * @private
 */
function renderLog(state) {
    if (!dom.actionLog) return;

    dom.actionLog.innerHTML = '';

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

    // Auto-scroll to bottom
    dom.actionLog.scrollTop = dom.actionLog.scrollHeight;
}

/**
 * Update draw and end turn button states.
 * @private
 */
function updateActionButtons(state) {
    const player = state.players[state.currentPlayerIndex];
    if (!player) return;

    const isCurrentPlayerHuman = player.isHuman;
    const phase = state.turnPhase;
    const nopeActive = state.nopeWindowActive;
    const modalActive = state.activeModal !== null;

    // Draw button: enabled during draw/play phase, not during nope/modal/defuse
    if (dom.drawBtn) {
        const canDraw = isCurrentPlayerHuman && phase === 'action' && !nopeActive && !modalActive;
        dom.drawBtn.disabled = !canDraw;

        // Pulse animation when it's the human player's turn and drawing is available
        if (canDraw) {
            dom.drawBtn.classList.add('draw-btn--pulse');
        } else {
            dom.drawBtn.classList.remove('draw-btn--pulse');
        }
    }

    // End turn button: enabled during draw or play phase
    // (player can end turn without playing cards — drawing is mandatory to end)
    if (dom.endTurnBtn) {
        const canEndTurn =
            isCurrentPlayerHuman && phase === 'action' && !nopeActive && !modalActive;
        dom.endTurnBtn.disabled = !canEndTurn;
    }
}

// ========== MODAL RENDERING ==========

/**
 * Render modals based on gameState.activeModal.
 * Opens the active modal, closes all others.
 * @private
 */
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

    // Close all modals first
    allModals.forEach(function (modalId) {
        const el = document.getElementById(modalId);
        if (el && el.classList.contains('modal--active') && modalId !== activeModal) {
            el.classList.remove('modal--active');
            el.setAttribute('aria-hidden', 'true');
        }
    });

    // Open active modal and populate content
    if (activeModal && allModals.indexOf(activeModal) !== -1) {
        const el = document.getElementById(activeModal);
        if (el) {
            el.classList.add('modal--active');
            el.setAttribute('aria-hidden', 'false');
        }

        // Populate modal content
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

/**
 * Render See the Future modal — show top 3 cards.
 * @private
 */
function renderPeekModal(state) {
    if (!dom.peekCards) return;
    dom.peekCards.innerHTML = '';

    const cards = (state.modalData && state.modalData.peekedCards) || [];
    cards.forEach(function (card) {
        const cardEl = renderCard(card, {disabled: true, variant: 'face'});
        dom.peekCards.appendChild(cardEl);
    });
}

/**
 * Render Defuse placement modal — deck position picker.
 * @private
 */
function renderDefuseModal(state) {
    if (!dom.defuseDeckPicker) return;
    dom.defuseDeckPicker.innerHTML = '';

    const deckSize = state.drawPile.length;

    // Create position selector
    const label = document.createElement('p');
    label.textContent = 'Choose a position (0 = top, ' + deckSize + ' = bottom):';
    dom.defuseDeckPicker.appendChild(label);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.id = 'defuse-position-slider';
    slider.min = '0';
    slider.max = String(deckSize);
    slider.value = String(Math.floor(deckSize / 2));
    slider.className = 'slider';
    dom.defuseDeckPicker.appendChild(slider);

    const valueDisplay = document.createElement('span');
    valueDisplay.className = 'slider-value';
    valueDisplay.textContent = slider.value;
    slider.addEventListener('input', function () {
        valueDisplay.textContent = slider.value;
    });
    dom.defuseDeckPicker.appendChild(valueDisplay);

    // Store reference for event handler
    dom.defusePositionSlider = slider;
}

/**
 * Render Favor target modal — list alive players.
 * @private
 */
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

/**
 * Render Favor give modal — target player selects card to give.
 * @private
 */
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

/**
 * Render Combo builder modal — select cards for combo.
 * @private
 */
function renderComboModal(state) {
    if (!dom.comboCardSelector) return;
    dom.comboCardSelector.innerHTML = '';

    const player = state.players[state.currentPlayerIndex];
    if (!player) return;

    const catCards = player.hand.filter(function (c) {
        return c.cornerIcon;
    });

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

/**
 * Render Nope modal — show nope prompt with stack info.
 * @private
 */
function renderNopeModal(state) {
    const data = state.modalData || {};
    const nopeStack = data.nopeStack || [];
    const pendingAction = data.pendingAction || {};
    const eligiblePlayers = data.eligiblePlayers || [];

    const titleEl = document.getElementById('nope-title');
    if (titleEl) {
        const nopeCount = nopeStack.length;
        const status = nopeCount % 2 === 1 ? 'CANCELLED' : 'PROCEEDS';
        titleEl.textContent =
            nopeCount > 0
                ? '⏱️ Nope Stack: ' + nopeCount + ' (' + status + ')'
                : '⏱️ Do you want to Nope?';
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

    const humanEligible = eligiblePlayers.some((p) => p.isHuman);
    const nopeYesBtn = document.getElementById('nope-yes-btn');
    if (nopeYesBtn) {
        if (humanEligible) {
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

/**
 * Render Three of a Kind naming modal — dropdown of card types.
 * Options are text-only (a native <option> cannot hold an image), so the
 * selected type's 32×32 manifest icon is previewed next to the dropdown.
 * @private
 */
function renderThreeKindModal(state) {
    if (!dom.cardNameSelect) return;
    dom.cardNameSelect.innerHTML = '';

    // Add all stealable card types as options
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

/**
 * Create the icon preview element once and keep it in sync with the dropdown.
 * @private
 */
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

/**
 * Draw the 32×32 manifest icon for the named card type.
 * @param {string} type - Card type id
 * @private
 */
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

/**
 * Render Discard browser modal — show discard pile cards.
 * @private
 */
function renderDiscardBrowserModal(state) {
    if (!dom.discardCards) return;
    dom.discardCards.innerHTML = '';

    const discardPile = state.discardPile || [];

    // Show cards in reverse order (most recent first)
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

// ========== GAME OVER ==========

/**
 * Render game over screen with winner.
 * @private
 */
function renderGameOver(state) {
    // Show game over screen
    if (dom.gameScreen) dom.gameScreen.classList.remove('screen--active');
    if (dom.gameOverScreen) dom.gameOverScreen.classList.add('screen--active');

    // Find winner
    const alivePlayers = (state.players || []).filter(function (p) {
        return p.isAlive;
    });
    const winner = alivePlayers.length === 1 ? alivePlayers[0] : null;

    if (dom.winnerText) {
        if (winner) {
            dom.winnerText.textContent = '🏆 ' + winner.name + ' wins!';
        } else {
            dom.winnerText.textContent = 'Game Over!';
        }
    }

    // Render per-player stats
    renderStats(state);
}

/**
 * Render per-player stats table on the game-over screen.
 * @private
 */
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

        // Header
        const header = document.createElement('div');
        header.className = 'stats-card__header';
        const nameSpan = document.createElement('span');
        nameSpan.className = 'stats-card__name';
        nameSpan.textContent =
            player.name + (player.isAI ? ' 🤖' : '') + (player.isAlive ? ' 🏆' : ' 💀');
        header.appendChild(nameSpan);
        card.appendChild(header);

        // Stats grid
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

// ========== PUBLIC API ==========

/**
 * Initialize the UI renderer.
 * Caches DOM references and subscribes to GameState.
 */
function init() {
    cacheDOM();
    renderDeckBack();
    renderTableBackground();
    GameState.subscribe(render);
    debug('[Module 10] Subscribed to GameState changes');
}

/**
 * Get the current defuse position slider value.
 * @returns {number} Selected position
 */
function getDefusePosition() {
    if (dom.defusePositionSlider) {
        return parseInt(dom.defusePositionSlider.value, 10);
    }
    return 0;
}

/**
 * Get selected combo cards from combo modal.
 * @returns {Array} Array of selected card instance IDs
 */
function getSelectedComboCards() {
    if (!dom.comboCardSelector) return [];
    const selected = dom.comboCardSelector.querySelectorAll('.card--selected');
    return Array.from(selected)
        .map(function (el) {
            return el.dataset.instanceId;
        })
        .filter(Boolean);
}

/**
 * Get selected card name from three-kind modal.
 * @returns {string} Selected card type
 */
function getSelectedCardName() {
    if (dom.cardNameSelect) {
        return dom.cardNameSelect.value;
    }
    return '';
}

/**
 * Force a manual re-render.
 */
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
    getSelectedComboCards: getSelectedComboCards,
    getSelectedCardName: getSelectedCardName
});

export {UIRenderer};
