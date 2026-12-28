// Module 15 — Online Client (overview: plan.md online_multiplayer M2)
//
// Browser-side glue for online multiplayer: room lobby, intent forwarding,
// and applying server-authoritative state views to the local mirror.
//
// In online mode the local GameState is a *mirror* — it is only ever written
// by applying the server's redacted view (GameState.setState(view)). User
// input is forwarded as intents; the server validates them against the real
// state and broadcasts fresh views. A hacked client can send anything but
// only receives what the rules allow.
//
// Requires the Socket.IO client served by the game server at
// /socket.io/socket.io.js (absent on GitHub Pages — solo/hot-seat still work).

import {GameState, debug} from '@ek/game-core';
import {UIRenderer} from './10-ui-renderer.js';
import {Events} from './12-events.js';
import {HotSeat} from './11-hotseat.js';

let socket = null;
let started = false;
let myPlayerId = null;
let lobby = null;
let rejoinPending = false;

const SESSION_KEY = 'ek-online-session';

const dom = {
    panel: () => document.getElementById('online-panel'),
    status: () => document.getElementById('online-status'),
    room: () => document.getElementById('online-room'),
    players: () => document.getElementById('online-players'),
    startBtn: () => document.getElementById('online-start-btn'),
    addAiBtn: () => document.getElementById('online-add-ai-btn'),
    rejoinBtn: () => document.getElementById('online-rejoin-btn')
};

function available() {
    return typeof window.io === 'function';
}

// Lazily fetch the Socket.IO client (served by the game server) only when the
// user actually hosts or joins — a static host (GitHub Pages) then never
// requests it on page load.
function loadClient() {
    return new Promise((resolve) => {
        if (available()) return resolve(true);
        const script = document.createElement('script');
        script.src = '/socket.io/socket.io.js';
        script.onload = () => resolve(available());
        script.onerror = () => resolve(false);
        document.head.appendChild(script);
    });
}

function isActive() {
    return started && socket !== null;
}

function readSession() {
    try {
        const parsed = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
        return parsed && parsed.token && parsed.code ? parsed : null;
    } catch (error) {
        return null;
    }
}

function storeSession(view) {
    if (!view || !view.token || !view.code) return;
    localStorage.setItem(SESSION_KEY, JSON.stringify({token: view.token, code: view.code}));
}

function clearSession() {
    localStorage.removeItem(SESSION_KEY);
}

function setStatus(message, kind = 'info') {
    debug(`[Online] ${message}`);
    const el = dom.status();
    if (el) {
        el.textContent = message;
        el.className = 'online-status' + (kind === 'error' ? ' online-status--error' : '');
    }
}

async function connect() {
    if (socket) return true;

    const loaded = await loadClient();
    if (!loaded) {
        setStatus(
            'No game server here — online play needs a self-hosted server (see SELF_HOSTING.md).',
            'error'
        );
        return false;
    }

    socket = window.io({transports: ['websocket', 'polling']});

    socket.on('lobby', (view) => {
        // A lobby push while a game is in progress is the server's Play Again
        // response: the room returned to the lobby, so this client leaves the
        // game and drops its socket. Initial host/join lobby views arrive
        // before `started` is set and render normally.
        if (started) {
            if (window.GameApp) window.GameApp.resetToSetupScreen();
            return;
        }
        lobby = view;
        rejoinPending = false;
        storeSession(view);
        renderRejoinButton();
        renderLobby();
    });

    socket.on('game-start', ({playerId}) => {
        rejoinPending = false;
        myPlayerId = playerId;
        started = true;

        HotSeat.setHotSeatMode(false);
        UIRenderer.setViewerPlayerId(playerId);
        if (window.GameApp) window.GameApp.showScreen('game-screen');
        UIRenderer.init();
        Events.init();
        setStatus('');
    });

    socket.on('state', ({you, view}) => {
        rejoinPending = false;
        myPlayerId = you;
        GameState.setState(view);
        UIRenderer.forceRender();
    });

    socket.on('error', ({message}) => {
        if (rejoinPending) {
            rejoinPending = false;
            clearSession();
            renderRejoinButton();
        }
        setStatus(message, 'error');
    });

    socket.on('disconnect', () => {
        if (started) {
            setStatus('Disconnected from server — reconnecting…', 'error');
        }
    });

    // A transport reconnect keeps the session token; ask the server for the
    // same seat without sending the user back to the setup screen.
    socket.on('connect', () => {
        if (!started) return;
        const stored = readSession();
        if (stored) requestRejoin(stored.token);
    });

    return true;
}

function requestRejoin(token) {
    if (!socket) return;
    rejoinPending = true;
    socket.emit('rejoin', {token});
}

function host(name) {
    clearSession();
    renderRejoinButton();
    connect().then((ok) => {
        if (!ok) return;
        socket.emit('host', {name});
        setStatus('Hosting…');
    });
}

function join(code, name) {
    clearSession();
    renderRejoinButton();
    connect().then((ok) => {
        if (!ok) return;
        socket.emit('join', {code, name});
        setStatus('Joining ' + String(code).toUpperCase() + '…');
    });
}

function rejoin() {
    const stored = readSession();
    if (!stored) {
        renderRejoinButton();
        setStatus('No saved session to rejoin.', 'error');
        return;
    }
    connect().then((ok) => {
        if (!ok) return;
        requestRejoin(stored.token);
        setStatus('Rejoining room ' + stored.code + '…');
    });
}

function addAI() {
    if (socket) socket.emit('add-ai');
}

function startGame() {
    if (socket) socket.emit('start');
}

function playAgain() {
    return sendIntent('play-again');
}

// --- Intents (called by 12-events intercepts) -------------------------------

function sendIntent(type, payload = {}) {
    if (!isActive()) return false;
    // Payload first so a payload field can never clobber the intent type.
    socket.emit('intent', {...payload, type});
    return true;
}

function playCard(cardInstanceId, targetId) {
    const payload = {cardInstanceId};
    if (targetId !== undefined && targetId !== null) payload.targetId = targetId;
    return sendIntent('play-card', payload);
}

function favorGive(cardInstanceId) {
    return sendIntent('favor-give', {cardInstanceId});
}

function comboSubmit(cardInstanceIds) {
    return sendIntent('combo-submit', {cardInstanceIds});
}

function targetSelect(targetId) {
    return sendIntent('target-select', {targetId});
}

function threeKindName(namedType) {
    return sendIntent('three-kind-name', {namedType});
}

function discardPick(cardInstanceId) {
    return sendIntent('discard-pick', {cardInstanceId});
}

function drawCard() {
    return sendIntent('draw');
}

function placeDefuse(position) {
    return sendIntent('defuse-place', {position});
}

function dismissPeek() {
    return sendIntent('dismiss-peek');
}

function respondNope(wantNope) {
    return sendIntent('nope', {wantNope: !!wantNope});
}

// --- Lobby rendering ---------------------------------------------------------

function renderLobby() {
    if (!lobby) return;

    const roomEl = dom.room();
    const playersEl = dom.players();
    const startBtn = dom.startBtn();

    if (roomEl) {
        roomEl.textContent = lobby.isHost
            ? 'Room code: ' + lobby.code + ' — share it with your friends.'
            : 'Joined room ' + lobby.code + '. Waiting for the host to start.';
    }
    if (playersEl) {
        playersEl.innerHTML = lobby.players
            .map((p) => {
                const suffix = p.isAI ? ' (AI)' : p.connected ? '' : ' (offline)';
                return `<div class="online-player">${escapeHtml(p.name)}${suffix}</div>`;
            })
            .join('');
    }
    if (startBtn) {
        startBtn.classList.toggle('hidden', !lobby.isHost);
        startBtn.disabled = !lobby.canStart;
        startBtn.textContent = 'Start Game (' + lobby.players.length + '/5)';
    }
    const addAiBtn = dom.addAiBtn();
    if (addAiBtn) {
        addAiBtn.classList.toggle('hidden', !lobby.isHost);
        addAiBtn.disabled = lobby.players.length >= 5;
    }
}

function renderRejoinButton() {
    const btn = dom.rejoinBtn();
    if (!btn) return;
    const stored = readSession();
    btn.classList.toggle('hidden', !stored);
    if (stored) btn.textContent = 'Rejoin room ' + stored.code;
}

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => {
        return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
}

// --- Setup-panel bindings (called from app.js) -------------------------------

function initSetupBindings() {
    const panel = dom.panel();
    if (!panel) return;

    const nameInput = document.getElementById('online-name');
    const hostBtn = document.getElementById('online-host-btn');
    const codeInput = document.getElementById('online-join-code');
    const joinBtn = document.getElementById('online-join-btn');
    const startBtn = dom.startBtn();
    const addAiBtn = dom.addAiBtn();
    const rejoinBtn = dom.rejoinBtn();

    const readName = () => (nameInput && nameInput.value.trim()) || 'Player';

    if (hostBtn) {
        hostBtn.addEventListener('click', () => host(readName()));
    }
    if (joinBtn) {
        joinBtn.addEventListener('click', () => {
            const code = codeInput ? codeInput.value.trim() : '';
            if (!code) {
                setStatus('Enter a room code to join.', 'error');
                return;
            }
            join(code, readName());
        });
    }
    if (startBtn) {
        startBtn.addEventListener('click', startGame);
    }
    if (addAiBtn) {
        addAiBtn.addEventListener('click', addAI);
    }
    if (rejoinBtn) {
        rejoinBtn.addEventListener('click', rejoin);
    }

    renderRejoinButton();
}

function reset() {
    UIRenderer.setViewerPlayerId(null);
    if (socket) {
        socket.disconnect();
        socket = null;
    }
    started = false;
    myPlayerId = null;
    lobby = null;
    rejoinPending = false;
    // The room survives Play Again, so the stored session stays valid.
    renderRejoinButton();
}

const OnlineClient = Object.freeze({
    available,
    isActive,
    myPlayerId: () => myPlayerId,
    host,
    join,
    rejoin,
    addAI,
    playCard,
    favorGive,
    comboSubmit,
    targetSelect,
    threeKindName,
    discardPick,
    drawCard,
    placeDefuse,
    dismissPeek,
    respondNope,
    sendIntent,
    playAgain,
    initSetupBindings,
    reset
});

export {OnlineClient};
