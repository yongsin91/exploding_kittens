// Rooms — lobby lifecycle for online games.
//
// M2 constraint: game-core's GameState is a module-level singleton, so ONE
// game may be active per server process at a time. Multiple rooms in the
// lobby are not supported in M2; the room-code mechanism exists so a later
// milestone (or a per-process game runner) can scale this without changing
// the client protocol. Self-hosting model: each host runs their own
// container/tunnel for their own friends — one room is enough.

import crypto from 'node:crypto';
import {createToken} from './session.js';

const MAX_PLAYERS = 5;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no ambiguous chars

const MAX_ROOMS_PER_IP = Number(process.env.EK_MAX_ROOMS_PER_IP || 5);
const ROOM_IDLE_MS = Number(process.env.EK_ROOM_IDLE_MS || 2 * 60 * 60 * 1000);
const ROOM_SWEEP_MS = Number(process.env.EK_ROOM_SWEEP_MS || 60000);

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

function countRoomsForIp(ip) {
    if (!ip) return 0;
    return [...rooms.values()].filter((r) => r.phase !== 'closed' && r.creatorIp === ip).length;
}

function createRoom(hostName, creatorIp = null) {
    // One room per process normally dominates, so the cap only fires once
    // multi-room support exists (or with a lowered EK_MAX_ROOMS_PER_IP).
    if (countRoomsForIp(creatorIp) >= MAX_ROOMS_PER_IP) {
        return {
            error: 'Too many rooms are open from this address. Try again later.'
        };
    }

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
        creatorIp: creatorIp || null,
        createdAt: Date.now(),
        lastActivity: Date.now()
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
    if (room.players.some((p) => p.socketId === socketId)) {
        return {error: 'You are already in this room.'};
    }
    const player = {
        socketId,
        name: String(name).slice(0, 20),
        playerId: null,
        connected: true,
        isAI: false,
        token: createToken(),
        disconnectedAt: null
    };
    room.players.push(player);
    touch(room);
    return {player};
}

function addAI(room) {
    if (room.players.length >= MAX_PLAYERS) {
        return {error: 'Room is full (5 players max).'};
    }
    if (room.phase !== 'lobby') {
        return {error: 'Game already in progress.'};
    }

    let n = room.players.filter((p) => p.isAI).length + 1;
    let name = 'AI ' + n;
    while (room.players.some((p) => p.name === name)) {
        n += 1;
        name = 'AI ' + n;
    }

    const player = {
        socketId: null,
        name,
        playerId: null,
        connected: true,
        isAI: true,
        token: null,
        disconnectedAt: null
    };
    room.players.push(player);
    touch(room);
    return {player};
}

function touch(room, now = Date.now()) {
    room.lastActivity = now;
}

function isIdle(room, idleMs = ROOM_IDLE_MS, now = Date.now()) {
    return now - room.lastActivity >= idleMs;
}

function closeRoom(room) {
    room.phase = 'closed';
    rooms.delete(room.code);
}

function isHost(room, socketId) {
    return room.hostSocketId === socketId;
}

function removePlayer(room, socketId) {
    const idx = room.players.findIndex((p) => p.socketId === socketId);
    if (idx === -1) return null;
    const [removed] = room.players.splice(idx, 1);
    if (room.players.length === 0 || room.players.every((p) => p.isAI)) {
        room.phase = 'closed';
        rooms.delete(room.code);
    } else if (room.hostSocketId === socketId) {
        const nextHost = room.players.find((p) => !p.isAI);
        room.hostSocketId = nextHost ? nextHost.socketId : null; // host migrates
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
    const you = youSocketId ? room.players.find((p) => p.socketId === youSocketId) || null : null;
    return {
        code: room.code,
        phase: room.phase,
        isHost: isHost(room, youSocketId),
        token: you ? you.token : null,
        players: room.players.map((p) => ({
            name: p.name,
            connected: p.connected,
            isAI: p.isAI
        })),
        canStart: isHost(room, youSocketId) && room.players.length >= 2
    };
}

export {
    MAX_ROOMS_PER_IP,
    ROOM_IDLE_MS,
    ROOM_SWEEP_MS,
    createRoom,
    getRoom,
    addPlayer,
    addAI,
    removePlayer,
    isHost,
    assignSeats,
    lobbyView,
    countRoomsForIp,
    touch,
    isIdle,
    closeRoom,
    rooms
};
