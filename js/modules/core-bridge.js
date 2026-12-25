// Core event bridge — wires game-core events to browser UI handlers.
//
// game-core emits events instead of importing UI modules (see
// packages/game-core/src/events.js). In the browser, this file is the
// subscriber: it translates core events into UI calls. The multiplayer
// server (M2+) will subscribe to the same events with socket handlers.

import {CoreEvents} from '@ek/game-core';
import {UIRenderer} from './10-ui-renderer.js';
import {HotSeat} from './11-hotseat.js';

CoreEvents.on('force-render', function () {
    UIRenderer.forceRender();
});

CoreEvents.on('nope-window', function ({playerId}) {
    if (HotSeat.isHotSeatMode()) {
        HotSeat.onNopeWindow(playerId);
    }
});
