import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest';
import {
    MUTE_STORAGE_KEY,
    parseMuted,
    serializeMuted,
    readMuted,
    writeMuted,
    playDecision,
    shouldPlay
} from '../../js/modules/16-sound.js';

const MODULE_PATH = '../../js/modules/16-sound.js';

function makeStorage(initial = {}) {
    const store = new Map(Object.entries(initial));

    return {
        getItem: vi.fn((key) => (store.has(key) ? store.get(key) : null)),
        setItem: vi.fn((key, value) => {
            store.set(key, String(value));
        }),
        removeItem: vi.fn((key) => {
            store.delete(key);
        }),
        store
    };
}

function makeWindow() {
    return {addEventListener: vi.fn()};
}

function createAudioStub() {
    const contexts = [];
    const sources = [];
    const gains = [];

    class FakeAudioContext {
        constructor() {
            this.state = 'suspended';
            this.destination = {};
            this.resume = vi.fn(() => {
                this.state = 'running';
                return Promise.resolve();
            });
            this.decodeAudioData = vi.fn(() => Promise.resolve({decoded: true}));
            this.createBufferSource = vi.fn(() => {
                const source = {buffer: null, connect: vi.fn(), start: vi.fn()};
                sources.push(source);
                return source;
            });
            this.createGain = vi.fn(() => {
                const gain = {gain: {value: 1}, connect: vi.fn()};
                gains.push(gain);
                return gain;
            });
            contexts.push(this);
        }
    }

    return {FakeAudioContext, contexts, sources, gains};
}

function makeFetch() {
    return vi.fn(() =>
        Promise.resolve({
            ok: true,
            status: 200,
            arrayBuffer: () => Promise.resolve(new ArrayBuffer(8))
        })
    );
}

async function loadSound() {
    vi.resetModules();
    return import(MODULE_PATH);
}

let fetchMock;

beforeEach(() => {
    fetchMock = makeFetch();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('window', makeWindow());
    vi.stubGlobal('localStorage', makeStorage());
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
});

describe('Module 16 — Sound manager mute-state helpers', () => {
    it('parses only the JSON boolean true as muted', () => {
        expect(parseMuted('true')).toBe(true);
        expect(parseMuted('false')).toBe(false);
        expect(parseMuted('1')).toBe(false);
        expect(parseMuted('"true"')).toBe(false);
        expect(parseMuted('not json')).toBe(false);
        expect(parseMuted(null)).toBe(false);
        expect(parseMuted(undefined)).toBe(false);
    });

    it('serialises the muted flag as a JSON boolean', () => {
        expect(serializeMuted(true)).toBe('true');
        expect(serializeMuted(false)).toBe('false');
        expect(serializeMuted(1)).toBe('true');
        expect(serializeMuted(0)).toBe('false');
    });

    it('reads the persisted flag from a storage-like object', () => {
        expect(readMuted(makeStorage({[MUTE_STORAGE_KEY]: 'true'}))).toBe(true);
        expect(readMuted(makeStorage({[MUTE_STORAGE_KEY]: 'false'}))).toBe(false);
        expect(readMuted(makeStorage())).toBe(false);
        expect(MUTE_STORAGE_KEY).toBe('ek-sound-muted');
    });

    it('writes the persisted flag and survives a read/write round-trip', () => {
        const storage = makeStorage();

        expect(writeMuted(storage, true)).toBe(true);
        expect(storage.setItem).toHaveBeenCalledWith(MUTE_STORAGE_KEY, 'true');
        expect(readMuted(storage)).toBe(true);

        writeMuted(storage, false);
        expect(storage.getItem(MUTE_STORAGE_KEY)).toBe('false');
        expect(readMuted(storage)).toBe(false);
    });

    it('never throws when storage is missing or broken', () => {
        const broken = {
            getItem: vi.fn(() => {
                throw new Error('blocked');
            }),
            setItem: vi.fn(() => {
                throw new Error('blocked');
            })
        };

        expect(readMuted(null)).toBe(false);
        expect(readMuted(broken)).toBe(false);
        expect(writeMuted(null, true)).toBe(false);
        expect(() => writeMuted(broken, true)).not.toThrow();
    });
});

describe('Module 16 — Sound manager play decision table', () => {
    it('refuses to play before a context exists', () => {
        expect(playDecision({hasContext: false, muted: false, known: true})).toBe('no-context');
        expect(shouldPlay({hasContext: false, muted: false, known: true})).toBe(false);
    });

    it('refuses to play while muted', () => {
        expect(playDecision({hasContext: true, muted: true, known: true})).toBe('muted');
        expect(shouldPlay({hasContext: true, muted: true, known: true})).toBe(false);
    });

    it('refuses to play an unknown sound name', () => {
        expect(playDecision({hasContext: true, muted: false, known: false})).toBe('unknown');
        expect(shouldPlay({hasContext: true, muted: false, known: false})).toBe(false);
    });

    it('plays only when context, mute and name checks all pass', () => {
        expect(playDecision({hasContext: true, muted: false, known: true})).toBe('ok');
        expect(shouldPlay({hasContext: true, muted: false, known: true})).toBe(true);
    });

    it('reports the earliest blocking reason first', () => {
        expect(playDecision({hasContext: false, muted: true, known: false})).toBe('no-context');
        expect(playDecision({hasContext: true, muted: true, known: false})).toBe('muted');
    });
});

describe('Module 16 — Sound manager lifecycle', () => {
    it('applies persisted mute on load before any context exists', async () => {
        vi.stubGlobal('localStorage', makeStorage({[MUTE_STORAGE_KEY]: 'true'}));
        const {Sound} = await loadSound();

        Sound.init();

        expect(Sound.isMuted()).toBe(true);
        await expect(Sound.play('draw')).resolves.toBe(false);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('registers one-time pointerdown and keydown listeners exactly once', async () => {
        const win = makeWindow();
        vi.stubGlobal('window', win);
        const {Sound} = await loadSound();

        Sound.init();
        Sound.init();

        expect(win.addEventListener).toHaveBeenCalledTimes(2);
        expect(win.addEventListener.mock.calls.map((call) => call[0])).toEqual([
            'pointerdown',
            'keydown'
        ]);
        win.addEventListener.mock.calls.forEach((call) => {
            expect(call[2]).toEqual({once: true});
        });
    });

    it('creates no AudioContext before a gesture and one shared context after it', async () => {
        const win = makeWindow();
        vi.stubGlobal('window', win);
        const audio = createAudioStub();
        vi.stubGlobal('AudioContext', audio.FakeAudioContext);
        const {Sound} = await loadSound();

        Sound.init();
        expect(audio.contexts).toHaveLength(0);

        win.addEventListener.mock.calls[0][1]();
        expect(audio.contexts).toHaveLength(1);
        expect(audio.contexts[0].resume).toHaveBeenCalledTimes(1);

        win.addEventListener.mock.calls[1][1]();
        expect(audio.contexts).toHaveLength(1);
    });

    it('resumes a suspended context from unlock and reuses it', async () => {
        const audio = createAudioStub();
        vi.stubGlobal('AudioContext', audio.FakeAudioContext);
        const {Sound} = await loadSound();

        const first = Sound.unlock();
        const second = Sound.unlock();

        expect(first).toBe(second);
        expect(audio.contexts).toHaveLength(1);
        expect(first.resume).toHaveBeenCalledTimes(1);
    });

    it('stays a safe no-op when AudioContext is unavailable', async () => {
        const {Sound} = await loadSound();

        expect(Sound.unlock()).toBe(null);
        await expect(Sound.play('draw')).resolves.toBe(false);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('persists setMuted and restores it after a reload', async () => {
        const storage = makeStorage();
        vi.stubGlobal('localStorage', storage);
        const first = await loadSound();

        first.Sound.setMuted(true);

        expect(first.Sound.isMuted()).toBe(true);
        expect(storage.getItem(MUTE_STORAGE_KEY)).toBe('true');

        const reloaded = await loadSound();
        reloaded.Sound.init();

        expect(reloaded.Sound.isMuted()).toBe(true);
    });
});

describe('Module 16 — Sound manager playback', () => {
    it('fetches, decodes and starts a known sound after unlock', async () => {
        const audio = createAudioStub();
        vi.stubGlobal('AudioContext', audio.FakeAudioContext);
        const {Sound} = await loadSound();
        Sound.unlock();

        await expect(Sound.play('draw')).resolves.toBe(true);

        expect(fetchMock).toHaveBeenCalledWith('assets/sfx/draw.wav');
        expect(audio.contexts[0].decodeAudioData).toHaveBeenCalledTimes(1);
        expect(audio.sources).toHaveLength(1);
        expect(audio.sources[0].start).toHaveBeenCalledWith(0);
        expect(audio.sources[0].connect).toHaveBeenCalled();
        expect(audio.gains[0].connect).toHaveBeenCalledWith(audio.contexts[0].destination);
    });

    it('caches the decoded buffer per sound name', async () => {
        const audio = createAudioStub();
        vi.stubGlobal('AudioContext', audio.FakeAudioContext);
        const {Sound} = await loadSound();
        Sound.unlock();

        await Sound.play('draw');
        await Sound.play('draw');

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(audio.contexts[0].decodeAudioData).toHaveBeenCalledTimes(1);
        expect(audio.sources).toHaveLength(2);
    });

    it('does not fetch when muted, unknown or before a context exists', async () => {
        const audio = createAudioStub();
        vi.stubGlobal('AudioContext', audio.FakeAudioContext);
        const {Sound} = await loadSound();

        await expect(Sound.play('draw')).resolves.toBe(false);

        Sound.unlock();
        Sound.setMuted(true);
        await expect(Sound.play('draw')).resolves.toBe(false);

        Sound.setMuted(false);
        await expect(Sound.play('does-not-exist')).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('never throws and logs a fetch failure', async () => {
        const audio = createAudioStub();
        vi.stubGlobal('AudioContext', audio.FakeAudioContext);
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        fetchMock.mockImplementationOnce(() => Promise.reject(new Error('offline')));
        const {Sound} = await loadSound();
        Sound.unlock();

        await expect(Sound.play('draw')).resolves.toBe(false);
        expect(errorSpy).toHaveBeenCalled();
        expect(audio.sources).toHaveLength(0);
    });

    it('never throws and logs a decode failure, then retries the fetch', async () => {
        const audio = createAudioStub();
        vi.stubGlobal('AudioContext', audio.FakeAudioContext);
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const {Sound} = await loadSound();
        Sound.unlock();

        audio.contexts[0].decodeAudioData.mockRejectedValueOnce(new Error('bad audio'));

        await expect(Sound.play('draw')).resolves.toBe(false);
        expect(errorSpy).toHaveBeenCalled();

        await expect(Sound.play('draw')).resolves.toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('exposes a frozen API with only the documented methods', async () => {
        const {Sound} = await loadSound();

        expect(Object.isFrozen(Sound)).toBe(true);
        expect(Object.keys(Sound).sort()).toEqual([
            'init',
            'isMuted',
            'play',
            'setMuted',
            'unlock'
        ]);
    });
});
