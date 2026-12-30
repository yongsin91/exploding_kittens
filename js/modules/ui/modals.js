// Modal rendering: peek, defuse, favor, combo, nope, three-of-a-kind, discard.

import {CARD_TYPES, Combo} from '@ek/game-core';
import ASSETS from '../00-assets.js';
import {dom} from './context.js';
import {createCardImage, renderCard, sortHandForDisplay} from './cards.js';

// Modal titles that carry a card's pixel icon instead of the legacy emoji
// text. The wording itself stays in index.html; only the icon is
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
export function renderModalTitleIcons() {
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

export function renderModals(state) {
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

    if (activeModal !== 'combo-modal' && activeComboKey !== null) {
        activeComboKey = null;
        renderedCombos = [];
    }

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

const COMBO_EFFECT_TEXT = Object.freeze({
    two_of_a_kind: 'Steal a random card from any player.',
    three_of_a_kind: 'Name a card and steal it from any player.',
    five_different: 'Pick any card from the discard pile.'
});

// The open combo modal owns the list highlight and the selector staging.
let activeComboKey = null;
let renderedCombos = [];

function comboCardIds(combo) {
    return combo.cards.map(function (card) {
        return card.instanceId;
    });
}

function comboEntryKey(combo) {
    return combo.type + ':' + comboCardIds(combo).join(',');
}

function comboEntryTitle(combo) {
    if (combo.type === 'five_different') return 'Five Different';

    const card = combo.cards[0];
    const label = card ? (card.emoji ? card.emoji + ' ' : '') + card.name : combo.icon;
    return (combo.type === 'two_of_a_kind' ? 'Two of a Kind' : 'Three of a Kind') + ' — ' + label;
}

function selectedComboIds() {
    return Array.from(dom.comboCardSelector.querySelectorAll('.card--selected')).map(function (el) {
        return el.dataset.instanceId;
    });
}

function sameSelection(ids) {
    const selected = selectedComboIds();
    if (selected.length !== ids.length) return false;
    const selectedSet = new Set(selected);
    return ids.every(function (id) {
        return selectedSet.has(id);
    });
}

// Drive the grid's own selection path so `selectedComboCards` in the events
// module stays in sync with the `.card--selected` classes.
function setComboSelection(ids) {
    const target = new Set(ids);
    Array.from(dom.comboCardSelector.querySelectorAll('.card')).forEach(function (el) {
        const shouldSelect = target.has(el.dataset.instanceId);
        if (el.classList.contains('card--selected') === shouldSelect) return;
        el.classList.toggle('card--selected', shouldSelect);
        if (window.Events && typeof window.Events.handleComboCardToggle === 'function') {
            window.Events.handleComboCardToggle(el.dataset.instanceId);
        }
    });
}

function updateComboEntryStates() {
    if (!dom.comboList || !dom.comboCardSelector) return;

    const active = renderedCombos.find(function (combo) {
        return comboEntryKey(combo) === activeComboKey;
    });
    // A manual grid toggle wins: the entry is a launcher, not a lock.
    if (active && !sameSelection(comboCardIds(active))) {
        activeComboKey = null;
    }
    const ids = new Set(active && activeComboKey !== null ? comboCardIds(active) : []);

    Array.from(dom.comboList.querySelectorAll('.combo-list__entry')).forEach(function (el) {
        el.classList.toggle('combo-list__entry--active', el.dataset.comboKey === activeComboKey);
    });
    Array.from(dom.comboCardSelector.querySelectorAll('.card')).forEach(function (el) {
        el.classList.toggle('card--combo-candidate', ids.has(el.dataset.instanceId));
    });
}

function handleComboEntryClick(key) {
    const combo = renderedCombos.find(function (candidate) {
        return comboEntryKey(candidate) === key;
    });
    if (!combo) return;

    const ids = comboCardIds(combo);
    if (activeComboKey === key) {
        // Second click on the staged entry deselects just its cards, leaving
        // any manual additions alone.
        const comboIds = new Set(ids);
        activeComboKey = null;
        setComboSelection(
            selectedComboIds().filter(function (id) {
                return !comboIds.has(id);
            })
        );
    } else {
        activeComboKey = key;
        setComboSelection(ids);
    }
    updateComboEntryStates();
}

function renderComboList(player) {
    if (!dom.comboList) return;
    dom.comboList.innerHTML = '';
    renderedCombos = Combo.detectAllCombos(player.hand);

    if (
        activeComboKey !== null &&
        !renderedCombos.some(function (combo) {
            return comboEntryKey(combo) === activeComboKey;
        })
    ) {
        activeComboKey = null;
    }

    renderedCombos.forEach(function (combo) {
        const key = comboEntryKey(combo);
        const entry = document.createElement('button');
        entry.type = 'button';
        entry.className = 'combo-list__entry';
        entry.dataset.comboType = combo.type;
        entry.dataset.comboKey = key;

        const title = document.createElement('span');
        title.className = 'combo-list__title';
        title.textContent = comboEntryTitle(combo);

        const effect = document.createElement('span');
        effect.className = 'combo-list__effect';
        effect.textContent = COMBO_EFFECT_TEXT[combo.type] || combo.description;

        const thumbnails = document.createElement('span');
        thumbnails.className = 'combo-list__thumbnails';
        combo.cards.forEach(function (card) {
            thumbnails.appendChild(renderCard(card, {showCorner: false}));
        });

        entry.appendChild(title);
        entry.appendChild(effect);
        entry.appendChild(thumbnails);
        entry.addEventListener('click', function () {
            handleComboEntryClick(key);
        });
        dom.comboList.appendChild(entry);
    });
}

function renderComboModal(state) {
    if (!dom.comboCardSelector) return;
    dom.comboCardSelector.innerHTML = '';

    const player = state.players[state.currentPlayerIndex];
    if (!player) return;

    renderComboList(player);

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
                updateComboEntryStates();
            }
        });
        dom.comboCardSelector.appendChild(cardEl);
    });

    if (catCards.length === 0) {
        const msg = document.createElement('p');
        msg.textContent = 'No cat cards available for combos.';
        dom.comboCardSelector.appendChild(msg);
    }

    updateComboEntryStates();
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
