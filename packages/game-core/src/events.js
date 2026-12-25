// Core event bus — the seam between game-core and UI layers.
//
// game-core is pure logic (no DOM imports). Where the core used to call UI
// modules directly (UIRenderer.forceRender, HotSeat.onNopeWindow), it now
// emits an event here; the browser layer subscribes via a bridge
// (js/modules/core-bridge.js). The future game server will subscribe with
// its own handlers instead (e.g. to broadcast nope windows to sockets).

const listeners = new Map();

function on(event, handler) {
    if (!listeners.has(event)) {
        listeners.set(event, new Set());
    }
    listeners.get(event).add(handler);
    return function off() {
        listeners.get(event)?.delete(handler);
    };
}

function emit(event, payload) {
    const set = listeners.get(event);
    if (!set) return;
    for (const handler of set) {
        try {
            handler(payload);
        } catch (error) {
            // A broken UI handler must never corrupt game logic.
            console.error(`[game-core] error in '${event}' handler:`, error);
        }
    }
}

function clear() {
    listeners.clear();
}

const CoreEvents = Object.freeze({on, emit, clear});

export {CoreEvents};
