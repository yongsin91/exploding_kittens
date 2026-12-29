import {describe, it, expect, beforeEach} from 'vitest';
import {createRoom, addPlayer, rooms} from '../../packages/server/src/rooms.js';

describe('Server rooms — one seat per socket', () => {
    beforeEach(() => {
        rooms.clear();
    });

    it('rejects a join from a socket that already holds a seat', () => {
        const {room} = createRoom('Host');
        addPlayer(room, 'sock-1', 'Alice');
        const before = room.players.length;

        const again = addPlayer(room, 'sock-1', 'Mallory');

        expect(again.error).toMatch(/already in this room/i);
        expect(again.player).toBeUndefined();
        expect(room.players).toHaveLength(before);
    });

    it('still fills the room with distinct sockets before reporting full', () => {
        const {room} = createRoom('Host');
        for (const [socketId, name] of [
            ['sock-2', 'Bob'],
            ['sock-3', 'Carol'],
            ['sock-4', 'Dave'],
            ['sock-5', 'Eve']
        ]) {
            expect(addPlayer(room, socketId, name).player).toBeDefined();
        }

        expect(room.players).toHaveLength(5);
        expect(addPlayer(room, 'sock-6', 'Frank').error).toMatch(/room is full/i);
    });
});
