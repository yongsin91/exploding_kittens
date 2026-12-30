// Player-hand rendering with deal/move animation preservation.

import {dom, getViewerIndex, uiRenderState} from './context.js';
import {renderCard, sortHandForDisplay} from './cards.js';
import {playStealAnimation} from './steal.js';

export const COMBO_HIGHLIGHT_CLASS = 'card--combo-candidate';

export function setComboHighlight(instanceIds) {
    if (!dom.playerHand) return;
    const ids = new Set(instanceIds || []);
    Array.from(dom.playerHand.querySelectorAll('.card')).forEach(function (cardEl) {
        cardEl.classList.toggle(COMBO_HIGHLIGHT_CLASS, ids.has(cardEl.dataset.instanceId));
    });
}

export function renderPlayerHand(state) {
    if (!dom.playerHand) return;

    const player = state.players[getViewerIndex(state)];
    if (!player || !player.isAlive) {
        if (dom.playerHand.children.length > 0) {
            dom.playerHand.innerHTML = '';
        }
        uiRenderState.lastHandKey = '';
        uiRenderState.lastHandPlayerIndex = -1;
        uiRenderState.lastHandInstanceIds = new Set();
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
        uiRenderState.lastHandKey = 'ai:' + getViewerIndex(state);
        uiRenderState.lastHandPlayerIndex = getViewerIndex(state);
        uiRenderState.lastHandInstanceIds = new Set();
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

    if (handKey === uiRenderState.lastHandKey) {
        return;
    }

    const newCardIds = new Set();
    if (getViewerIndex(state) === uiRenderState.lastHandPlayerIndex) {
        handIds.forEach(function (id) {
            if (!uiRenderState.lastHandInstanceIds.has(id)) {
                newCardIds.add(id);
            }
        });
    }

    dom.playerHand.innerHTML = '';

    const turnPhase = state.turnPhase;
    const nopeActive = state.nopeWindowActive;
    const modalActive = state.activeModal !== null;
    const canPlay = turnPhase === 'action' && !nopeActive && !modalActive;

    let stolenCardEl = null;
    let stolenCard = null;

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

        const isStolen =
            newCardIds.has(card.instanceId) && card.instanceId === state.lastStolenCardId;
        if (isStolen) {
            stolenCardEl = cardEl;
            stolenCard = card;
        } else if (state.lastDrawnCardId && card.instanceId === state.lastDrawnCardId) {
            cardEl.classList.add('card--slide-to-hand');
            cardEl.classList.add('card--deal-in');
        }

        if (!isStolen && newCardIds.has(card.instanceId)) {
            cardEl.classList.add('card--slide-to-hand');
            cardEl.classList.add('card--deal-in');
        }

        dom.playerHand.appendChild(cardEl);
    });

    if (stolenCardEl) {
        playStealAnimation(stolenCardEl, stolenCard, state);
    }

    if (player.hand.length === 0) {
        const emptyMsg = document.createElement('p');
        emptyMsg.className = 'hand-empty';
        emptyMsg.textContent = 'No cards in hand — draw to end your turn';
        dom.playerHand.appendChild(emptyMsg);
    }

    uiRenderState.lastHandKey = handKey;
    uiRenderState.lastHandPlayerIndex = getViewerIndex(state);
    uiRenderState.lastHandInstanceIds = new Set(handIds);
}
