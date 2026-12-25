// Rooms — lobby lifecycle for online games.
//
// M2 constraint: game-core's GameState is a module-level singleton, so ONE
// game may be active per server process at a time. Multiple rooms in the
// lobby are not supported in M2; the room-code mechanism exists so a later
// milestone (or a per-process game runner) can scale this without changing
// the client protocol. Self-hosting model: each host runs their own
// container/tunnel for their own friends — one room is enough.

import crypto from 'node:crypto';

const MAX_PLAYERS = 5;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no ambiguous chars

const rooms = new Map(); // code -> room

function generateCode() {
    let code;
    do {
        code = Array.from(
            crypto.randomBytes(4),
            (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]
        ).join('');
    } while (rooms.has(code));
    return code;
}

function createRoom(hostName) {
    // Single active game per process (see header note).
    const existing = [...rooms.values()].find((r) => r.phase !== 'closed');
    if (existing) {
        return {
            error: 'A game is already running on this server. Only one room is supported per server instance.'
        };
    }

    const room = {
        code: generateCode(),
        phase: 'lobby', // lobby | active | game-over | closed
        players: [], // {socketId, name, playerId (assigned at start), connected}
        hostSocketId: null,
        createdAt: Date.now()
    };
    rooms.set(room.code, room);
    const host = addPlayer(room, null, hostName);
    room.hostSocketId = null; // set by index.js once the socket is known
    return {room, hostPlayer: host.player};
}

function getRoom(code) {
    const room = rooms.get(String(code || '').toUpperCase());
    return room && room.phase !== 'closed' ? room : null;
}

function addPlayer(room, socketId, name) {
    if (room.players.length >= MAX_PLAYERS) {
        return {error: 'Room is full (5 players max).'};
    }
    if (room.phase !== 'lobby') {
        return {error: 'Game already in progress.'};
    }
    const player = {socketId, name: String(name).slice(0, 20), playerId: null, connected: true};
    room.players.push(player);
    return {player};
}

function isHost(room, socketId) {
    return room.hostSocketId === socketId;
}

function removePlayer(room, socketId) {
    const idx = room.players.findIndex((p) => p.socketId === socketId);
    if (idx === -1) return null;
    const [removed] = room.players.splice(idx, 1);
    if (room.players.length === 0) {
        room.phase = 'closed';
        rooms.delete(room.code);
    } else if (room.hostSocketId === socketId) {
        room.hostSocketId = room.players[0].socketId; // host migrates
    }
    return removed;
}

// Player ids are seat indices, stable for the whole game.
function assignSeats(room) {
    room.players.forEach((p, i) => {
        p.playerId = i;
    });
}

function lobbyView(room, youSocketId) {
    return {
        code: room.code,
        phase: room.phase,
        isHost: isHost(room, youSocketId),
        players: room.players.map((p) => ({name: p.name, connected: p.connected})),
        canStart: isHost(room, youSocketId) && room.players.length >= 2
    };
}

export {createRoom, getRoom, addPlayer, removePlayer, isHost, assignSeats, lobbyView, rooms};
