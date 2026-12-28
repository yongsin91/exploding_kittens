// Nope window timing — deadline + countdown for online play.
//
// The nope *rules* (eligibility, stacking, odd/even resolution) live in
// @ek/game-core's Nope module; this file only supplies the missing headless
// expiry timer. Core only arms its timer when an AI player exists, which is
// never the case online (M4 introduces AI seats), so the server arms its own
// deadline and broadcasts a per-viewer countdown through the onChange hook
// wired up by index.js.

import {GAME_CONFIG, GameState, Nope} from '@ek/game-core';

let expiryTimeout = null;
let countdownInterval = null;
let deadline = 0;
let closureBroadcast = false; // a server path already broadcast the close
let onChange = null; // set by index.js → broadcast views

function setOnChange(fn) {
    onChange = fn;
}

function isActive() {
    return Nope.isNopeWindowActive();
}

function clearTimer() {
    if (expiryTimeout) {
        clearTimeout(expiryTimeout);
        expiryTimeout = null;
    }
    if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
    }
    deadline = 0;
}

function notify() {
    if (onChange) onChange();
}

function armTimer() {
    clearTimer();
    deadline = Date.now() + GAME_CONFIG.NOPE_WINDOW_DURATION_MS;

    countdownInterval = setInterval(() => {
        if (!Nope.isNopeWindowActive()) {
            // Core can close the window on its own (AI auto-nope/auto-close),
            // bypassing the server expiry timer. Notify so clients still get
            // the post-resolution broadcast — unless an intent handler already
            // broadcast this close.
            clearTimer();
            if (!closureBroadcast) notify();
            closureBroadcast = true;
            return;
        }
        const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        GameState.mutate((state) => {
            if (state.modalData) state.modalData.nopeCountdown = remaining;
        });
        notify();
    }, 500);

    expiryTimeout = setTimeout(() => {
        clearTimer();
        if (Nope.isNopeWindowActive()) Nope.forceCloseNopeWindow();
        closureBroadcast = true;
        notify();
    }, GAME_CONFIG.NOPE_WINDOW_DURATION_MS);
}

function markResolved() {
    closureBroadcast = true;
}

function open(action) {
    // Core resolves synchronously when nobody is eligible and returns true.
    closureBroadcast = false;
    const ok = Nope.openNopeWindow(action);
    if (ok && Nope.isNopeWindowActive()) armTimer();
    return ok;
}

function abort() {
    // Called on game reset / back-to-lobby. Do NOT resolve a pending action.
    clearTimer();
}

export {setOnChange, isActive, open, markResolved, clearTimer, abort};
