// Module 16 — Sound Manager (overview: TECHNICAL.md § Module 16)

import ASSETS from './00-assets.js';
import {debug} from './01-constants.js';

debug('[Module 16: Sound Manager] Loading...');

const MUTE_STORAGE_KEY = 'ek-sound-muted';
const MASTER_VOLUME = 0.5;

let audioContext = null;
let muted = false;
let listenersRegistered = false;
const bufferCache = new Map();

function getWindow() {
    return typeof window === 'undefined' ? null : window;
}

function getStorage() {
    try {
        return globalThis.localStorage ?? null;
    } catch (error) {
        return null;
    }
}

function parseMuted(raw) {
    if (raw === null || raw === undefined) return false;

    try {
        return JSON.parse(raw) === true;
    } catch (error) {
        return false;
    }
}

function serializeMuted(value) {
    return JSON.stringify(Boolean(value));
}

function readMuted(storage) {
    if (!storage) return false;

    try {
        return parseMuted(storage.getItem(MUTE_STORAGE_KEY));
    } catch (error) {
        return false;
    }
}

function writeMuted(storage, value) {
    if (!storage) return false;

    try {
        storage.setItem(MUTE_STORAGE_KEY, serializeMuted(value));
        return true;
    } catch (error) {
        return false;
    }
}

function playDecision({hasContext, muted: isMuted, known}) {
    if (!hasContext) return 'no-context';
    if (isMuted) return 'muted';
    if (!known) return 'unknown';
    return 'ok';
}

function shouldPlay(options) {
    return playDecision(options) === 'ok';
}

function isKnownSound(name) {
    return Object.prototype.hasOwnProperty.call(ASSETS.sfx, name);
}

function createAudioContext() {
    try {
        const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        if (typeof AudioContextClass !== 'function') return null;

        const context = new AudioContextClass();
        if (context.state === 'suspended' && typeof context.resume === 'function') {
            Promise.resolve(context.resume()).catch((error) => {
                console.error('[Sound] Failed to resume AudioContext:', error);
            });
        }
        return context;
    } catch (error) {
        console.error('[Sound] Failed to create AudioContext:', error);
        return null;
    }
}

function unlock() {
    if (audioContext) return audioContext;

    audioContext = createAudioContext();
    if (!audioContext) {
        debug('[Sound] AudioContext is not available');
    }
    return audioContext;
}

function init() {
    muted = readMuted(getStorage());

    const win = getWindow();
    if (!win || listenersRegistered) return;

    listenersRegistered = true;
    win.addEventListener('pointerdown', unlock, {once: true});
    win.addEventListener('keydown', unlock, {once: true});
}

function loadBuffer(name) {
    const cached = bufferCache.get(name);
    if (cached) return cached;

    const entry = ASSETS.sfx[name];
    const promise = fetch(entry.src)
        .then((response) => {
            if (!response.ok) {
                throw new Error(`HTTP ${response.status} for ${entry.src}`);
            }
            return response.arrayBuffer();
        })
        .then((data) => audioContext.decodeAudioData(data));

    bufferCache.set(name, promise);
    promise.catch(() => {
        if (bufferCache.get(name) === promise) {
            bufferCache.delete(name);
        }
    });
    return promise;
}

async function startSound(name) {
    try {
        const buffer = await loadBuffer(name);
        if (!audioContext || muted) return false;

        const source = audioContext.createBufferSource();
        const gain = audioContext.createGain();
        gain.gain.value = MASTER_VOLUME;
        source.buffer = buffer;
        source.connect(gain);
        gain.connect(audioContext.destination);
        source.start(0);
        return true;
    } catch (error) {
        console.error(`[Sound] Failed to play "${name}":`, error);
        debug(`[Sound] Playback failed for "${name}": ${error.message}`);
        return false;
    }
}

function play(name) {
    const decision = playDecision({
        hasContext: Boolean(audioContext),
        muted,
        known: isKnownSound(name)
    });

    if (decision !== 'ok') {
        debug(`[Sound] Skipped "${name}": ${decision}`);
        return Promise.resolve(false);
    }

    return startSound(name);
}

function setMuted(value) {
    muted = Boolean(value);
    writeMuted(getStorage(), muted);
    return muted;
}

function isMuted() {
    return muted;
}

const Sound = Object.freeze({
    init,
    play,
    setMuted,
    isMuted,
    unlock
});

export {
    Sound,
    MUTE_STORAGE_KEY,
    parseMuted,
    serializeMuted,
    readMuted,
    writeMuted,
    playDecision,
    shouldPlay
};
