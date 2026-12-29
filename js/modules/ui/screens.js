// Screen dispatcher: game screen, game over and stats.

import ASSETS from '../00-assets.js';
import {Sound} from '../16-sound.js';
import {dom, uiRenderState} from './context.js';
import {
    renderAttackTurnCounter,
    renderComboHint,
    renderDeckInfo,
    renderDiscardPile,
    renderOpponents,
    updateActionButtons,
    updateCurrentPlayerName
} from './board.js';
import {renderPlayerHand} from './hand.js';
import {renderLog} from './log.js';
import {renderModals} from './modals.js';
import {createAvatarImage} from './avatars.js';

export function renderTableBackground() {
    if (!dom.gameScreen) return;
    dom.gameScreen.style.backgroundImage = `url(${ASSETS.table.src})`;
}

export function render(state) {
    if (!state) return;

    if (state.gamePhase === 'game-over') {
        renderGameOver(state);
        return;
    }

    uiRenderState.gameOverSoundPlayed = false;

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
    renderComboHint(state);
    updateActionButtons(state);
    updateCurrentPlayerName(state);
    renderAttackTurnCounter(state);
}

function playGameOverSound(state, winner) {
    if (uiRenderState.gameOverSoundPlayed) return;
    uiRenderState.gameOverSoundPlayed = true;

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
