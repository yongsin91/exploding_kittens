// Sessions — reconnect tokens for human seats.
//
// A seat keeps its token for the lifetime of the room. A socket that drops
// during an active game may present the token again within EK_RECONNECT_MS
// (default 60s) to get the same seat, hand, and room back. After the grace
// window the seat is converted to an AI and the token stops working.

import crypto from 'node:crypto';

const RECONNECT_MS = Number(process.env.EK_RECONNECT_MS || 60000);

function createToken() {
    return crypto.randomBytes(16).toString('hex');
}

function findSeatByToken(room, token) {
    if (!room || typeof token !== 'string' || token.length === 0) return null;
    return room.players.find((p) => p.token === token) || null;
}

function isReconnectOpen(seat, now = Date.now()) {
    return (
        !!seat &&
        !seat.isAI &&
        typeof seat.disconnectedAt === 'number' &&
        now - seat.disconnectedAt < RECONNECT_MS
    );
}

export {RECONNECT_MS, createToken, findSeatByToken, isReconnectOpen};
