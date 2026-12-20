// Module 11 — Hot-Seat (overview: TECHNICAL.md § Module 11)

import {debug} from './01-constants.js';
import {GameState} from './03-game-state.js';
import {UIRenderer} from './10-ui-renderer.js';
import {Nope} from './08-nope.js';

debug('[Module 11: Hot-Seat Mode Controller] Loading...');

let isHotSeat = false;
let passScreenActive = false;
let pendingNopePlayerId = null;
let nopePlayerQueue = [];

function showPassScreen(playerName) {
    passScreenActive = true;

    let overlay = document.getElementById('pass-screen-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'pass-screen-overlay';
        overlay.className = 'pass-screen-overlay';

        const content = document.createElement('div');
        content.className = 'pass-screen-content';

        const icon = document.createElement('div');
        icon.className = 'pass-screen-icon';
        icon.textContent = '📱';
        content.appendChild(icon);

        const title = document.createElement('h2');
        title.id = 'pass-screen-title';
        title.className = 'pass-screen-title';
        content.appendChild(title);

        const subtitle = document.createElement('p');
        subtitle.className = 'pass-screen-subtitle';
        subtitle.textContent = 'Make sure no one else can see the screen.';
        content.appendChild(subtitle);

        const btn = document.createElement('button');
        btn.id = 'pass-screen-btn';
        btn.className = 'btn btn--primary btn--large';
        btn.textContent = "I'm Ready";
        btn.addEventListener('click', function () {
            hidePassScreen();
        });
        content.appendChild(btn);

        overlay.appendChild(content);
        document.body.appendChild(overlay);
    }

    const titleEl = document.getElementById('pass-screen-title');
    if (titleEl) {
        titleEl.textContent = 'Pass device to ' + playerName;
    }

    overlay.classList.add('pass-screen--active');
    overlay.style.display = 'flex';
}

function hidePassScreen() {
    passScreenActive = false;
    const overlay = document.getElementById('pass-screen-overlay');
    if (overlay) {
        overlay.classList.remove('pass-screen--active');
        overlay.style.display = 'none';
    }

    if (UIRenderer && typeof UIRenderer.forceRender === 'function') {
        UIRenderer.forceRender();
    }
}

function isPassScreenActive() {
    return passScreenActive;
}

function showFavorGiveScreen(targetPlayerId) {
    const state = GameState.getState();
    const targetPlayer = state.players[targetPlayerId];
    if (!targetPlayer) return;

    showPassScreen(targetPlayer.name);

    // After pass screen is dismissed, the favor-give-modal will be shown
    // by UIRenderer since activeModal is set to 'favor-give-modal'
    // The pass screen overlay covers the modal until dismissed
}

function showNopePrompt(excludePlayerId) {
    const state = GameState.getState();
    const alivePlayers = (state.players || []).filter(function (p) {
        return p.isAlive && p.id !== excludePlayerId;
    });

    nopePlayerQueue = alivePlayers.map(function (p) {
        return p.id;
    });
    pendingNopePlayerId = null;

    processNextNopePlayer();
}

function processNextNopePlayer() {
    if (nopePlayerQueue.length === 0) {
        pendingNopePlayerId = null;
        if (Nope && typeof Nope.closeNopeWindow === 'function') {
            Nope.closeNopeWindow();
        }
        return;
    }

    const nextPlayerId = nopePlayerQueue.shift();
    const state = GameState.getState();
    const player = state.players[nextPlayerId];

    if (!player || !player.isAlive) {
        processNextNopePlayer();
        return;
    }

    if (Nope && typeof Nope.canPlayerNope === 'function') {
        if (!Nope.canPlayerNope(nextPlayerId)) {
            processNextNopePlayer();
            return;
        }
    }

    pendingNopePlayerId = nextPlayerId;

    showPassScreen(player.name);
}

function getPendingNopePlayerId() {
    return pendingNopePlayerId;
}

function handleNopeResponse(wantNope) {
    const playerId = pendingNopePlayerId;

    if (wantNope && playerId !== null) {
        if (Nope && typeof Nope.playNope === 'function') {
            Nope.playNope(playerId);
        }
        // After a nope, other players can counter-nope
        // Re-build queue with remaining alive players
        const state = GameState.getState();
        const action = Nope ? Nope.getPendingAction() : null;
        const originalPlayerId = action ? action.playerId : null;
        nopePlayerQueue = (state.players || [])
            .filter(function (p) {
                return p.isAlive && p.id !== playerId && p.id !== originalPlayerId;
            })
            .map(function (p) {
                return p.id;
            });
    }

    pendingNopePlayerId = null;
    processNextNopePlayer();
}

function hideHandForNonCurrentPlayers() {
    const state = GameState.getState();
    if (!state.players || state.players.length === 0) return;

    // In hot-seat, opponents area should show card backs only
    // (UIRenderer already does this — this is a safety check)
    const hand = document.getElementById('player-hand');
    if (hand && passScreenActive) {
        hand.style.visibility = 'hidden';
    } else if (hand) {
        hand.style.visibility = '';
    }
}

function isHotSeatMode() {
    return isHotSeat;
}

function setHotSeatMode(value) {
    isHotSeat = !!value;
}

function onTurnStart(playerId) {
    if (!isHotSeat) return;

    const state = GameState.getState();
    const player = state.players[playerId];
    if (!player) return;

    if (!player.isAlive) return;

    showPassScreen(player.name);
}

function onFavorRequest(targetPlayerId) {
    if (!isHotSeat) return;
    showFavorGiveScreen(targetPlayerId);
}

function onNopeWindow(excludePlayerId) {
    if (!isHotSeat) return;
    showNopePrompt(excludePlayerId);
}

function hideSpecialScreens() {
    hidePassScreen();
    pendingNopePlayerId = null;
    nopePlayerQueue = [];
}

function onPeekStart(playerId) {
    if (!isHotSeat) return;

    const state = GameState.getState();
    const player = state.players[playerId];
    if (!player) return;

    if (state.currentPlayerIndex !== playerId) {
        showPassScreen(player.name);
    }
}

function reset() {
    hidePassScreen();
    isHotSeat = false;
    pendingNopePlayerId = null;
    nopePlayerQueue = [];
}

const HotSeat = Object.freeze({
    showPassScreen: showPassScreen,
    hidePassScreen: hidePassScreen,
    isPassScreenActive: isPassScreenActive,

    showFavorGiveScreen: showFavorGiveScreen,
    onFavorRequest: onFavorRequest,

    showNopePrompt: showNopePrompt,
    handleNopeResponse: handleNopeResponse,
    getPendingNopePlayerId: getPendingNopePlayerId,

    hideHandForNonCurrentPlayers: hideHandForNonCurrentPlayers,
    onPeekStart: onPeekStart,

    isHotSeatMode: isHotSeatMode,
    setHotSeatMode: setHotSeatMode,

    onTurnStart: onTurnStart,
    onNopeWindow: onNopeWindow,

    hideSpecialScreens: hideSpecialScreens,
    reset: reset
});

export {HotSeat};
