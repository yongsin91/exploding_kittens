// Player-hand rendering with deal/move animation preservation.

import {GameState} from '@ek/game-core';
import {dom, getViewerIndex, uiRenderState, viewerPlayerId} from './context.js';
import {renderCard, sortHandForDisplay} from './cards.js';
import {playStealAnimation, prefersReducedMotion} from './steal.js';

export const COMBO_HIGHLIGHT_CLASS = 'card--combo-candidate';

const VICTIM_FADE_CLASS = 'card--stolen-out';
const VICTIM_FADE_FALLBACK_MS = 3000;

function victimFadeMs() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--victim-fade-ms');
    const ms = parseInt(raw, 10);
    return Number.isFinite(ms) ? ms : VICTIM_FADE_FALLBACK_MS;
}

function findCardElement(cardId) {
    if (!dom.playerHand) return null;
    return (
        Array.from(dom.playerHand.querySelectorAll('.card')).find(function (cardEl) {
            return cardEl.dataset.instanceId === cardId;
        }) || null
    );
}

function tracksVictimSteal(state, victimId) {
    if (viewerPlayerId !== null) return viewerPlayerId === victimId;
    const victim = state.players[victimId];
    return Boolean(victim && victim.isHuman);
}

function captureVictimSteal(state) {
    const victimId = state.lastStolenFromPlayerId;
    const cardId = state.lastStolenCardId;
    const pending = uiRenderState.pendingVictimSteal;
    if (!Number.isInteger(victimId) || !cardId || state.lastStolenFromDiscard) return pending;
    // Only this viewer's own hand can replay a fade. Steals between other
    // players leave the global markers pointing elsewhere, so ignore them
    // instead of letting them overwrite a still-pending victim fade.
    if (!tracksVictimSteal(state, victimId)) return pending;
    if (pending) return pending;
    if (uiRenderState.lastVictimStealCardId === cardId) return null;

    const victim = state.players[victimId];
    if (!victim) return null;

    const displayHand = sortHandForDisplay(victim.hand);
    const index = displayHand.findIndex(function (c) {
        return c.instanceId === cardId;
    });
    const stored = {
        victimId: victimId,
        cardId: cardId,
        card: index >= 0 ? displayHand[index] : null,
        index: index >= 0 ? index : 0,
        animated: false
    };
    uiRenderState.pendingVictimSteal = stored;
    return stored;
}

function victimCanAnimate(pending, state) {
    if (getViewerIndex(state) !== pending.victimId) return false;
    const victim = state.players[pending.victimId];
    if (!victim) return false;
    return viewerPlayerId !== null || victim.isHuman;
}

function consumeVictimSteal(pending) {
    uiRenderState.lastVictimStealCardId = pending.cardId;
    uiRenderState.pendingVictimSteal = null;
}

function finishVictimSteal(pending) {
    if (uiRenderState.pendingVictimSteal !== pending) return;
    consumeVictimSteal(pending);
    uiRenderState.lastHandKey = '';
    renderPlayerHand(GameState.getState());
}

function animateVictimCard(cardEl, pending) {
    pending.animated = true;
    cardEl.classList.add(VICTIM_FADE_CLASS);

    let done = false;
    function finish() {
        if (done) return;
        done = true;
        cardEl.removeEventListener('animationend', finish);
        finishVictimSteal(pending);
    }

    cardEl.addEventListener('animationend', finish, {once: true});
    setTimeout(finish, victimFadeMs() + 200);
}

export function setComboHighlight(instanceIds) {
    if (!dom.playerHand) return;
    const ids = new Set(instanceIds || []);
    Array.from(dom.playerHand.querySelectorAll('.card')).forEach(function (cardEl) {
        cardEl.classList.toggle(COMBO_HIGHLIGHT_CLASS, ids.has(cardEl.dataset.instanceId));
    });
}

export function renderPlayerHand(state) {
    if (!dom.playerHand) return;

    const pendingVictimSteal = captureVictimSteal(state);
    if (uiRenderState.pendingVictimSteal && uiRenderState.pendingVictimSteal.animated) {
        return;
    }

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

    let victimFade = null;
    const victimCardRemoved =
        pendingVictimSteal &&
        !displayHand.some(function (card) {
            return card.instanceId === pendingVictimSteal.cardId;
        });

    if (victimCardRemoved && victimCanAnimate(pendingVictimSteal, state)) {
        if (prefersReducedMotion()) {
            consumeVictimSteal(pendingVictimSteal);
        } else {
            const existingCard = findCardElement(pendingVictimSteal.cardId);
            if (existingCard) {
                animateVictimCard(existingCard, pendingVictimSteal);
                return;
            }
            if (pendingVictimSteal.card) {
                victimFade = pendingVictimSteal;
            } else {
                consumeVictimSteal(pendingVictimSteal);
            }
        }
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

    const handToRender = victimFade ? displayHand.slice() : displayHand;
    if (victimFade) {
        const insertAt = Math.min(victimFade.index, handToRender.length);
        handToRender.splice(insertAt, 0, victimFade.card);
    }

    handToRender.forEach(function (card, index) {
        const cardEl = renderCard(card, {
            clickable: canPlay,
            disabled: !canPlay,
            onClick: function (clickedCard) {
                if (window.Events && typeof window.Events.handleCardClick === 'function') {
                    window.Events.handleCardClick(clickedCard.instanceId);
                }
            }
        });

        const totalCards = handToRender.length;
        const maxRotation = 15;
        const rotation =
            totalCards > 1
                ? (index - (totalCards - 1) / 2) * (maxRotation / Math.max(totalCards - 1, 1))
                : 0;
        cardEl.style.transform = 'rotate(' + rotation + 'deg)';

        if (victimFade && card.instanceId === victimFade.cardId) {
            cardEl.classList.add(VICTIM_FADE_CLASS);
            dom.playerHand.appendChild(cardEl);
            return;
        }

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

    if (victimFade) {
        const fadingCard = findCardElement(victimFade.cardId);
        if (fadingCard) {
            animateVictimCard(fadingCard, victimFade);
        } else {
            consumeVictimSteal(victimFade);
        }
        return;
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
