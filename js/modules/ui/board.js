// Board, pile, opponent and action-button rendering.

import {Combo} from '@ek/game-core';
import ASSETS from '../00-assets.js';
import {dom, getOpponents, uiRenderState, viewerPlayerId} from './context.js';
import {createCardImage, renderCard} from './cards.js';
import {createAvatarImage, updateAvatarImage} from './avatars.js';
import {renderComboHighlight} from './combo-highlight.js';

export function updateCurrentPlayerName(state) {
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

export function renderAttackTurnCounter(state) {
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

export function renderDeckInfo(state) {
    if (dom.deckCount) {
        dom.deckCount.textContent = state.drawPile.length;
    }
}

export function renderDiscardPile(state) {
    if (!dom.discardPile) return;

    if (dom.discardLabel) {
        dom.discardLabel.textContent = 'Discard (' + state.discardPile.length + ')';
    }

    const topCard =
        state.discardPile.length > 0 ? state.discardPile[state.discardPile.length - 1] : null;

    if (topCard && topCard.instanceId === uiRenderState.lastDiscardTopInstanceId) {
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

        uiRenderState.lastDiscardTopInstanceId = topCard.instanceId;
        dom.discardPile.appendChild(cardEl);
    } else {
        uiRenderState.lastDiscardTopInstanceId = null;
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

export function renderOpponents(state) {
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

    if (signature === uiRenderState.lastOpponentSignature) {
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

    uiRenderState.lastOpponentSignature = signature;
}

const COMBO_HINT_TEXT = Object.freeze({
    five_different: 'You can play a combo — 5 different cats',
    three_of_a_kind: 'You can play a combo — 3 matching cats',
    two_of_a_kind: 'You can play a combo — 2 matching cats'
});

export function renderComboHint(state) {
    if (!dom.comboHint) return;

    const player = state.players[state.currentPlayerIndex];
    const isViewerTurn = viewerPlayerId === null || state.currentPlayerIndex === viewerPlayerId;
    const combo = player && player.isHuman && isViewerTurn ? Combo.detectCombo(player.hand) : null;
    const text = combo ? COMBO_HINT_TEXT[combo.type] || '' : '';

    dom.comboHint.textContent = text;
    dom.comboHint.classList.toggle('hidden', !text);
    renderComboHighlight(state, combo);
}

export function updateActionButtons(state) {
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
