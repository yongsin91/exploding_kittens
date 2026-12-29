// @ek/server — HTTP static hosting + Socket.IO game transport on one port.
//
// Protocol (all client messages are *intents*; the server is authoritative):
//   C→S 'host'   {name}                      → S→C 'lobby' {view}
//   C→S 'join'  {code, name}                 → S→C 'lobby' {view} | 'error'
//   C→S 'rejoin' {token}                      → S→C 'lobby' | 'game-start' + 'state'
//   C→S 'add-ai' {}          (host, lobby)    → S→C 'lobby' {view}
//   C→S 'start' {}        (host, ≥2 players) → S→C 'game-start' {playerId}
//   C→S intent 'play-card' {cardInstanceId, targetId?}
//   C→S intent 'draw' {}
//   C→S intent 'defuse-place' {position}
//   C→S intent 'dismiss-peek' {}
//   C→S intent 'nope' {wantNope}
//   C→S intent 'favor-give' {cardInstanceId}
//   C→S intent 'combo-submit' {cardInstanceIds}
//   C→S intent 'target-select' {targetId}
//   C→S intent 'three-kind-name' {namedType}
//   C→S intent 'discard-pick' {cardInstanceId}
//   C→S intent 'play-again' {}                      (game-over only → 'lobby')
//   C→S intent 'e2e-give' {playerId, cardType}        (only when EK_E2E=1)
//   C→S intent 'e2e-clear-hand' {playerId}        (only when EK_E2E=1)
//   C→S intent 'e2e-stack-deck' {types}           (only when EK_E2E=1)
//   S→C 'state' {you, view}  — after every accepted intent / lifecycle event
//   S→C 'lobby' {view}       — lobby membership changes
//   S→C 'error' {message}   — rejected intent (also logged server-side)
//
// M4: human seats carry reconnect tokens (see session.js) and the host can
// fill lobby seats with AI (ai-turn.js drives their turns server-side).
// One room per process remains the M2 constraint.

import http from 'node:http';
import {Server} from 'socket.io';
import {GameState} from '@ek/game-core';
import {serveStatic} from './static.js';
import * as Rooms from './rooms.js';
import * as Game from './game.js';
import * as NopeWindow from './nope-window.js';
import * as Session from './session.js';
import * as AITurn from './ai-turn.js';
import {buildPlayerView} from './views.js';
import {
    validHostPayload,
    validJoinPayload,
    validRejoinPayload,
    validIntentPayload,
    resolveIntent
} from './validate.js';

const PORT = Number(process.env.PORT || 8080);

const server = http.createServer(serveStatic);
const io = new Server(server, {
    // Restrict to same-origin pages; the game is served from this server.
    cors: {origin: false}
});

const MAX_INTENTS_PER_SECOND = 10;
const intentTimestamps = new Map(); // socket.id -> recent timestamps
const reconnectTimers = new Map(); // token -> takeover timeout

function rateLimited(socket) {
    const now = Date.now();
    let stamps = intentTimestamps.get(socket.id);
    if (!stamps) {
        stamps = [];
        intentTimestamps.set(socket.id, stamps);
    }
    stamps.push(now);
    while (stamps.length && now - stamps[0] > 1000) stamps.shift();
    return stamps.length > MAX_INTENTS_PER_SECOND;
}

function socketRoom(socket) {
    for (const room of Rooms.rooms.values()) {
        if (room.players.some((p) => p.socketId === socket.id)) return room;
    }
    return null;
}

function seatOf(room, socket) {
    return room.players.find((p) => p.socketId === socket.id) || null;
}

function broadcastLobby(room) {
    for (const p of room.players) {
        if (!p.socketId) continue;
        io.to(p.socketId).emit('lobby', Rooms.lobbyView(room, p.socketId));
    }
}

function broadcastState(room) {
    if (room.phase !== 'active' && room.phase !== 'game-over') return;
    for (const p of room.players) {
        if (!p.socketId) continue;
        const view = buildPlayerView(Game.getState(), p.playerId);
        io.to(p.socketId).emit('state', {you: p.playerId, view});
    }
}

function publishGame(room) {
    broadcastState(room);
    if (Game.gameOver() && room.phase === 'active') {
        room.phase = 'game-over';
        broadcastState(room);
    }
    AITurn.maybeStart(room);
}

function clearTakeover(token) {
    const timer = reconnectTimers.get(token);
    if (timer) {
        clearTimeout(timer);
        reconnectTimers.delete(token);
    }
}

function clearRoomTimers(room) {
    for (const p of room.players) {
        if (p.token) clearTakeover(p.token);
    }
}

function closeRoom(room) {
    const hadGame = room.phase === 'active' || room.phase === 'game-over';
    AITurn.abort();
    clearRoomTimers(room);
    Rooms.closeRoom(room);
    if (hadGame) GameState.reset();
}

function sweepIdleRooms(now = Date.now()) {
    for (const room of [...Rooms.rooms.values()]) {
        if (Rooms.isIdle(room, Rooms.ROOM_IDLE_MS, now)) closeRoom(room);
    }
}

const sweepInterval = setInterval(sweepIdleRooms, Rooms.ROOM_SWEEP_MS);
if (typeof sweepInterval.unref === 'function') sweepInterval.unref();

function scheduleTakeover(room, seat) {
    if (!seat.token) return;
    clearTakeover(seat.token);

    const token = seat.token;
    const timer = setTimeout(() => {
        reconnectTimers.delete(token);
        if (room.phase === 'closed' || seat.connected) return;
        AITurn.convertSeatToAI(seat);
        // Once every human seat has timed out there is nobody left to play
        // against; close the room so the process can host a fresh game.
        if (room.players.every((p) => p.isAI)) {
            closeRoom(room);
            return;
        }
        publishGame(room);
    }, Session.RECONNECT_MS);
    reconnectTimers.set(token, timer);
}

AITurn.setOnChange((room) => publishGame(room));

const intents = {
    'play-card': (room, seat, {cardInstanceId, targetId}) =>
        Game.playCard(seat.playerId, cardInstanceId, targetId ?? null),
    draw: (room, seat) => Game.drawCard(seat.playerId),
    'defuse-place': (room, seat, {position}) => Game.placeDefuse(seat.playerId, position),
    'dismiss-peek': (room, seat) => Game.dismissPeek(seat.playerId),
    nope: (room, seat, {wantNope}) => Game.respondNope(seat.playerId, wantNope !== false),
    'favor-give': (room, seat, {cardInstanceId}) => Game.favorGive(seat.playerId, cardInstanceId),
    'combo-submit': (room, seat, {cardInstanceIds}) =>
        Game.comboSubmit(seat.playerId, cardInstanceIds),
    'target-select': (room, seat, {targetId}) => Game.targetSelect(seat.playerId, targetId),
    'three-kind-name': (room, seat, {namedType}) => Game.threeKindName(seat.playerId, namedType),
    'discard-pick': (room, seat, {cardInstanceId}) =>
        Game.discardPick(seat.playerId, cardInstanceId),
    'play-again': (room) => {
        Game.backToLobby(room);
        return null;
    }
};

if (process.env.EK_E2E === '1') {
    intents['e2e-give'] = (room, seat, {playerId, cardType, type}) =>
        Game.e2eGive(playerId, cardType || type);
    intents['e2e-clear-hand'] = (room, seat, {playerId}) => Game.e2eClearHand(playerId);
    intents['e2e-stack-deck'] = (room, seat, {types}) => Game.e2eStackDeck(types);
}

// Timer-driven nope resolution (expiry / decline auto-close) mutates state
// outside an intent handler, so broadcast whenever the window changes.
NopeWindow.setOnChange(() => {
    const room = [...Rooms.rooms.values()].find(
        (r) => r.phase === 'active' || r.phase === 'game-over'
    );
    if (!room) return;
    publishGame(room);
});

io.on('connection', (socket) => {
    socket.on('host', (payload) => {
        if (!validHostPayload(payload)) {
            socket.emit('error', {message: 'Invalid message.'});
            return;
        }
        const created = Rooms.createRoom(payload.name, socket.handshake.address);
        if (created.error) {
            socket.emit('error', {message: created.error});
            return;
        }
        const {room, hostPlayer} = created;
        hostPlayer.socketId = socket.id;
        room.hostSocketId = socket.id;
        socket.emit('lobby', Rooms.lobbyView(room, socket.id));
    });

    socket.on('join', (payload) => {
        if (!validJoinPayload(payload)) {
            socket.emit('error', {message: 'Invalid message.'});
            return;
        }
        const room = Rooms.getRoom(payload.code);
        if (!room) {
            socket.emit('error', {message: 'Room not found. Check the code.'});
            return;
        }
        const added = Rooms.addPlayer(room, socket.id, payload.name);
        if (added.error) {
            socket.emit('error', {message: added.error});
            return;
        }
        broadcastLobby(room);
    });

    socket.on('add-ai', () => {
        const room = socketRoom(socket);
        if (!room || !Rooms.isHost(room, socket.id) || room.phase !== 'lobby') return;
        const added = Rooms.addAI(room);
        if (added.error) {
            socket.emit('error', {message: added.error});
            return;
        }
        broadcastLobby(room);
    });

    socket.on('rejoin', (payload) => {
        if (!validRejoinPayload(payload)) {
            socket.emit('error', {message: 'Invalid message.'});
            return;
        }
        const token = payload.token;
        let room = null;
        let seat = null;
        for (const candidate of Rooms.rooms.values()) {
            const found = Session.findSeatByToken(candidate, token);
            if (found) {
                room = candidate;
                seat = found;
                break;
            }
        }

        if (!room || !seat || !Session.isReconnectOpen(seat)) {
            socket.emit('error', {
                message: 'That session has expired. Host or join a new game.'
            });
            return;
        }

        clearTakeover(seat.token);
        Rooms.touch(room);
        const wasHost = room.hostSocketId === seat.socketId;
        seat.socketId = socket.id;
        seat.connected = true;
        seat.disconnectedAt = null;
        if (wasHost) room.hostSocketId = socket.id;

        if (room.phase === 'lobby') {
            socket.emit('lobby', Rooms.lobbyView(room, socket.id));
            return;
        }

        socket.emit('game-start', {playerId: seat.playerId});
        socket.emit('state', {
            you: seat.playerId,
            view: buildPlayerView(Game.getState(), seat.playerId)
        });
    });

    socket.on('start', () => {
        const room = socketRoom(socket);
        if (!room || !Rooms.isHost(room, socket.id)) return;
        if (room.players.length < 2) {
            socket.emit('error', {message: 'Need at least 2 players to start.'});
            return;
        }
        if (room.phase !== 'lobby') return;

        Rooms.touch(room);
        Rooms.assignSeats(room);
        Game.startGame(room);

        for (const p of room.players) {
            if (!p.socketId) continue;
            io.to(p.socketId).emit('game-start', {playerId: p.playerId});
            io.to(p.socketId).emit('state', {
                you: p.playerId,
                view: buildPlayerView(Game.getState(), p.playerId)
            });
        }

        AITurn.maybeStart(room);
    });

    socket.on('intent', (payload) => {
        if (rateLimited(socket)) return; // silently drop floods
        if (!validIntentPayload(payload)) {
            socket.emit('error', {message: 'Invalid message.'});
            return;
        }

        const room = socketRoom(socket);
        if (!room) return;
        Rooms.touch(room);
        // Normal intents require an active game; Play Again is the one
        // exception, accepted only from the game-over phase.
        const allowed =
            room.phase === 'active' ||
            (room.phase === 'game-over' && payload.type === 'play-again');
        if (!allowed) return;
        const seat = seatOf(room, socket);
        if (!seat || !seat.connected) return;

        const handler = resolveIntent(intents, payload.type);
        if (!handler) return;

        if (room.phase === 'active' && room.players.some((p) => !p.isAI && !p.connected)) {
            socket.emit('error', {
                message: 'Waiting for a disconnected player to reconnect…'
            });
            return;
        }

        try {
            const rejection = handler(room, seat, payload);
            if (rejection) {
                socket.emit('error', {message: rejection.error});
                return;
            }
            if (payload.type === 'play-again') {
                // backToLobby() reset the game and put the room back in the
                // lobby phase; tell every client so it can return to setup.
                AITurn.abort();
                broadcastLobby(room);
                return;
            }
            if (!NopeWindow.isActive()) NopeWindow.markResolved();
            publishGame(room);
        } catch (err) {
            console.error('[intent]', payload.type, err);
            socket.emit('error', {message: 'Internal error.'});
        }
    });

    socket.on('disconnect', () => {
        intentTimestamps.delete(socket.id);
        const room = socketRoom(socket);
        if (!room) return;

        const seat = seatOf(room, socket);
        if (seat) seat.connected = false;

        // Nobody is left to reconnect to — close the room and reset the
        // singleton game state so the next lobby starts clean.
        if (room.phase !== 'lobby' && room.players.every((p) => !p.connected)) {
            closeRoom(room);
            return;
        }

        if (room.phase === 'lobby') {
            Rooms.removePlayer(room, socket.id);
            if (!Rooms.rooms.has(room.code)) {
                GameState.reset();
                return;
            }
            broadcastLobby(room);
            return;
        }

        if (seat) {
            seat.disconnectedAt = Date.now();
            scheduleTakeover(room, seat);
        }
    });
});

server.listen(PORT, () => {
    process.stdout.write(`[ek-server] listening on http://localhost:${PORT}\n`);
});
