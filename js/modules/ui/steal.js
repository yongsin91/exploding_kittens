// Steal-in animation: a ghost copy of a just-received card flies from its
// source (giver's panel or the discard pile) into the receiver's hand slot.
// Cosmetic only — the hand is already rendered underneath the ghost.

import {renderCard} from './cards.js';

const STEAL_CLASS = 'steal-card-animation';
const ARRIVING_CLASS = 'card--steal-arriving';
const FLIGHT_MS = 520;

export function prefersReducedMotion() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function findSource(state) {
    if (state.lastStolenFromDiscard) {
        return document.getElementById('discard-pile');
    }
    if (Number.isInteger(state.lastStolenFromPlayerId)) {
        return document.querySelector(
            '.opponent-panel[data-player-id="' + state.lastStolenFromPlayerId + '"]'
        );
    }
    return null;
}

/**
 * Fly a ghost card from the steal source to the target hand card, revealing
 * the real card when the flight ends.
 * @param {HTMLElement} targetCardEl - the rendered card in the hand
 * @param {object} card - card data to render in the ghost
 * @param {object} state - game state carrying the last steal source
 * @returns {HTMLElement|null} the ghost element, or null when not animating
 */
export function playStealAnimation(targetCardEl, card, state) {
    if (!targetCardEl || !card || !state || prefersReducedMotion()) return null;

    const source = findSource(state);
    if (!source) return null;

    const to = targetCardEl.getBoundingClientRect();
    if (!to.width || !to.height) return null;

    const from = source.getBoundingClientRect();
    const deltaX = from.left + from.width / 2 - (to.left + to.width / 2);
    const deltaY = from.top + from.height / 2 - (to.top + to.height / 2);

    const ghost = renderCard(card, {disabled: true});
    ghost.classList.add(STEAL_CLASS);
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.left = to.left + 'px';
    ghost.style.top = to.top + 'px';
    ghost.style.width = to.width + 'px';
    ghost.style.height = to.height + 'px';
    ghost.style.setProperty('--steal-dx', deltaX + 'px');
    ghost.style.setProperty('--steal-dy', deltaY + 'px');
    ghost.style.setProperty('--steal-duration', FLIGHT_MS + 'ms');

    targetCardEl.classList.add(ARRIVING_CLASS);

    function finish() {
        ghost.remove();
        targetCardEl.classList.remove(ARRIVING_CLASS);
    }

    ghost.addEventListener('animationend', finish, {once: true});
    setTimeout(finish, FLIGHT_MS + 200);
    document.body.appendChild(ghost);

    return ghost;
}
