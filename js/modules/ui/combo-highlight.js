// Issue #299 — local, cosmetic highlight of the exact hand instances that form
// the best combo. Hovering the hint previews it; clicking toggles it on.

import {Combo} from '@ek/game-core';
import {setComboHighlight} from './hand.js';

let currentKey = '';
let currentIds = [];
let persistentKey = null;
let hovering = false;

/**
 * Return the instance ids of the cards Combo.detectCombo selected for the
 * best combo in this hand. Empty when the hand offers no combo.
 * @param {Array<object>} hand
 * @returns {string[]}
 */
export function getComboCandidateIds(hand) {
    const combo = Combo.detectCombo(hand);
    if (!combo || !Array.isArray(combo.cards)) return [];
    return combo.cards.map(function (card) {
        return card.instanceId;
    });
}

/**
 * Key that identifies the current player and hand. Any turn or hand change
 * changes the key, which is what clears a persistent glow.
 * @param {object} state
 * @returns {string}
 */
export function getComboHighlightKey(state) {
    if (!state || !Array.isArray(state.players)) return '';
    const player = state.players[state.currentPlayerIndex];
    if (!player || !Array.isArray(player.hand)) return '';

    return (
        String(state.currentPlayerIndex) +
        ':' +
        player.hand
            .map(function (card) {
                return card.instanceId;
            })
            .join(',')
    );
}

function applyHighlight() {
    const visible = hovering || (persistentKey !== null && persistentKey === currentKey);
    setComboHighlight(visible ? currentIds : []);
}

export function renderComboHighlight(state, combo) {
    const ids =
        combo && Array.isArray(combo.cards)
            ? combo.cards.map(function (card) {
                  return card.instanceId;
              })
            : [];
    const key = getComboHighlightKey(state);

    if (key !== currentKey) {
        currentKey = key;
        persistentKey = null;
        hovering = false;
    }

    currentIds = ids;
    applyHighlight();
}

export function previewComboHighlight(active) {
    const next = Boolean(active);
    if (next && (hovering || currentIds.length === 0)) return;
    if (!next && !hovering) return;
    hovering = next;
    applyHighlight();
}

export function toggleComboHighlight() {
    if (currentIds.length === 0) return false;

    // The pointer is normally over the hint during a click; drop the hover
    // preview so a second click really clears the visible glow.
    hovering = false;
    persistentKey = persistentKey === currentKey ? null : currentKey;
    applyHighlight();
    return persistentKey !== null;
}
