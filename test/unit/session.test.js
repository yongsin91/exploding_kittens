import {describe, it, expect, beforeEach} from 'vitest';
import {
    RECONNECT_MS,
    createToken,
    findSeatByToken,
    isReconnectOpen
} from '../../packages/server/src/session.js';
import {
    createRoom,
    addAI,
    addPlayer,
    removePlayer,
    assignSeats,
    lobbyView,
    rooms
} from '../../packages/server/src/rooms.js';

describe('Server sessions — reconnect tokens', () => {
    it('creates a 32-character hex token', () => {
        expect(createToken()).toMatch(/^[0-9a-f]{32}$/);
    });

    it('finds a seat by its token', () => {
        const room = {players: [{token: 'abc'}, {token: 'def'}]};
        expect(findSeatByToken(room, 'def')).toBe(room.players[1]);
        expect(findSeatByToken(room, 'missing')).toBe(null);
        expect(findSeatByToken(null, 'abc')).toBe(null);
    });

    it('opens the reconnect window only for a recently dropped human seat', () => {
        const now = 100000;
        expect(isReconnectOpen({isAI: false, disconnectedAt: now - 10}, now)).toBe(true);
        expect(isReconnectOpen({isAI: false, disconnectedAt: now - RECONNECT_MS}, now)).toBe(false);
        expect(isReconnectOpen({isAI: false, disconnectedAt: null}, now)).toBe(false);
        expect(isReconnectOpen({isAI: true, disconnectedAt: now - 10}, now)).toBe(false);
    });
});

describe('Server rooms — lobby AI seats', () => {
    beforeEach(() => {
        rooms.clear();
    });

    it('gives the human host a token and no AI flag', () => {
        const {room, hostPlayer} = createRoom('Alice');
        expect(hostPlayer.token).toMatch(/^[0-9a-f]{32}$/);
        expect(hostPlayer.isAI).toBe(false);
        expect(room.players).toHaveLength(1);
    });

    it('adds an AI seat with no socket and no token', () => {
        const {room} = createRoom('Alice');
        const added = addAI(room);
        expect(added.player.name).toBe('AI 1');
        expect(added.player.isAI).toBe(true);
        expect(added.player.socketId).toBe(null);
        expect(added.player.token).toBe(null);
        expect(room.players).toHaveLength(2);
    });

    it('shows AI seats in the lobby view and only exposes the viewer token', () => {
        const {room, hostPlayer} = createRoom('Alice');
        const added = addPlayer(room, 'socket-b', 'Bob');
        addAI(room);

        const view = lobbyView(room, 'socket-b');
        expect(view.players.map((p) => p.isAI)).toEqual([false, false, true]);
        expect(view.players[2].name).toBe('AI 1');
        expect(view.token).toBe(added.player.token);
        expect(view.token).not.toBe(hostPlayer.token);
        expect(lobbyView(room, 'unknown-socket').token).toBe(null);
    });

    it('caps the room at five seats', () => {
        const {room} = createRoom('Alice');
        for (let i = 0; i < 4; i++) addAI(room);
        expect(room.players).toHaveLength(5);
        expect(addAI(room).error).toMatch(/full/i);
    });

    it('assigns stable seat ids including AI seats', () => {
        const {room} = createRoom('Alice');
        addPlayer(room, 'socket-b', 'Bob');
        addAI(room);
        assignSeats(room);
        expect(room.players.map((p) => p.playerId)).toEqual([0, 1, 2]);
    });

    it('migrates host to the next human and closes a room left with only AI', () => {
        const {room, hostPlayer} = createRoom('Alice');
        const bob = addPlayer(room, 'socket-b', 'Bob');
        hostPlayer.socketId = 'socket-a';
        room.hostSocketId = 'socket-a';
        addAI(room);

        removePlayer(room, 'socket-a');
        expect(room.hostSocketId).toBe(bob.player.socketId);
        expect(lobbyView(room, 'socket-b').isHost).toBe(true);

        removePlayer(room, 'socket-b');
        expect(rooms.has(room.code)).toBe(false);
    });
});
