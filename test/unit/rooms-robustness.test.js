import {describe, it, expect, beforeEach} from 'vitest';
import {
    MAX_ROOMS_PER_IP,
    ROOM_IDLE_MS,
    createRoom,
    addPlayer,
    addAI,
    touch,
    isIdle,
    countRoomsForIp,
    closeRoom,
    rooms
} from '../../packages/server/src/rooms.js';

describe('Server rooms — activity tracking', () => {
    beforeEach(() => {
        rooms.clear();
    });

    it('stamps a new room with its creator IP and last activity', () => {
        const before = Date.now();
        const {room} = createRoom('Alice', '203.0.113.7');
        expect(room.creatorIp).toBe('203.0.113.7');
        expect(room.lastActivity).toBeGreaterThanOrEqual(before);
    });

    it('refreshes the activity stamp on joins and AI fills', () => {
        const {room} = createRoom('Alice', '203.0.113.7');
        room.lastActivity = 1;

        addPlayer(room, 'socket-b', 'Bob');
        expect(room.lastActivity).toBeGreaterThan(1);

        room.lastActivity = 1;
        addAI(room);
        expect(room.lastActivity).toBeGreaterThan(1);
    });

    it('touches a room on demand for rejoin/start/intent activity', () => {
        const {room} = createRoom('Alice', '203.0.113.7');
        touch(room, 5000);
        expect(room.lastActivity).toBe(5000);
    });

    it('treats a room as idle only once it passes the idle window', () => {
        const room = {lastActivity: 1000};
        expect(isIdle(room, ROOM_IDLE_MS, 1000 + ROOM_IDLE_MS - 1)).toBe(false);
        expect(isIdle(room, ROOM_IDLE_MS, 1000 + ROOM_IDLE_MS)).toBe(true);
    });

    it('removes a closed room from the registry', () => {
        const {room} = createRoom('Alice', '203.0.113.7');
        closeRoom(room);
        expect(room.phase).toBe('closed');
        expect(rooms.has(room.code)).toBe(false);
    });
});

describe('Server rooms — per-IP cap', () => {
    beforeEach(() => {
        rooms.clear();
    });

    function seedRoom(code, ip) {
        const room = {
            code,
            phase: 'lobby',
            creatorIp: ip,
            players: [],
            hostSocketId: null,
            createdAt: Date.now(),
            lastActivity: Date.now()
        };
        rooms.set(code, room);
        return room;
    }

    it('counts only open rooms for an address', () => {
        seedRoom('AAAA', '203.0.113.7');
        seedRoom('BBBB', '203.0.113.7');
        seedRoom('CCCC', '198.51.100.4');
        seedRoom('DDDD', '203.0.113.7').phase = 'closed';

        expect(countRoomsForIp('203.0.113.7')).toBe(2);
        expect(countRoomsForIp('198.51.100.4')).toBe(1);
        expect(countRoomsForIp('192.0.2.1')).toBe(0);
    });

    it(`rejects a host past ${MAX_ROOMS_PER_IP} open rooms for one address`, () => {
        for (let i = 0; i < MAX_ROOMS_PER_IP; i++) {
            seedRoom('ROOM' + i, '203.0.113.7');
        }

        const created = createRoom('Mallory', '203.0.113.7');
        expect(created.room).toBeUndefined();
        expect(created.error).toMatch(/too many rooms/i);

        // A different address is unaffected by another address's cap; the
        // one-room guard is what stops it here.
        const other = createRoom('Alice', '198.51.100.4');
        expect(other.error).toMatch(/already running/i);
    });

    it('still reports the single-room guard first when an address is under the cap', () => {
        createRoom('Alice', '203.0.113.7');
        const created = createRoom('Bob', '203.0.113.7');
        expect(created.error).toMatch(/already running/i);
    });
});
