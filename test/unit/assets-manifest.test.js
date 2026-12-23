import {describe, it, expect} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {PNG} from 'pngjs';
import {CARD_TYPES} from '../../js/modules/01-constants.js';
import ASSETS from '../../js/modules/00-assets.js';
import {P} from '../../scripts/art/palette.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const FACE_WIDTH = 80;
const FACE_HEIGHT = 112;
const ICON_WIDTH = 32;
const ICON_HEIGHT = 32;
const BACK_WIDTH = 80;
const BACK_HEIGHT = 112;
const TABLE_WIDTH = 64;
const TABLE_HEIGHT = 64;
const AVATAR_SIZE = 48;
const AVATAR_COUNT = 6;
const EFFECT_FRAME_WIDTH = 80;
const EFFECT_FRAME_HEIGHT = 112;
const MAX_UNIQUE_COLOURS = 32;
const EFFECT_NAMES = ['explosion', 'defuse', 'nope', 'shuffle', 'draw'];
const EFFECT_FRAMES = {explosion: 12, defuse: 10, nope: 8, shuffle: 10, draw: 8};
const EFFECT_DURATIONS = {explosion: 900, defuse: 750, nope: 600, shuffle: 750, draw: 600};
const SFX_NAMES = ['draw', 'play', 'explode', 'defuse', 'nope', 'shuffle', 'favor', 'win', 'lose'];
const SFX_DURATIONS = {
    draw: 150,
    play: 120,
    explode: 700,
    defuse: 330,
    nope: 260,
    shuffle: 420,
    favor: 320,
    win: 720,
    lose: 720
};
const SFX_SAMPLE_RATE = 22050;
const SFX_DURATION_TOLERANCE = 0.15;

/**
 * All card types defined in module 01 — the manifest must cover exactly these.
 */
const CARD_TYPE_IDS = Object.keys(CARD_TYPES).sort();

/**
 * Flatten the manifest into a list of {name, src, width, height} image entries.
 * @param {Object} manifest - Asset manifest
 * @returns {Array<{name: string, src: string, width: number, height: number}>}
 */
function flattenEntries(manifest) {
    const entries = [];

    Object.keys(manifest.cards).forEach((type) => {
        const cardAssets = manifest.cards[type];
        ['face', 'icon'].forEach((kind) => {
            entries.push({name: `${type}.${kind}`, ...cardAssets[kind]});
        });
    });

    entries.push({name: 'back', ...manifest.back});
    entries.push({name: 'table', ...manifest.table});

    return entries;
}

/**
 * Flatten the effect manifest into sheet entries.
 * @param {Object} manifest - Asset manifest
 * @returns {Array<{name: string, src: string, frameWidth: number, frameHeight: number, frames: number, duration: number}>}
 */
function flattenEffects(manifest) {
    return Object.keys(manifest.effects || {}).map((name) => {
        const entry = manifest.effects[name];

        return {name, ...entry};
    });
}

function toHex(red, green, blue) {
    const channel = (value) => value.toString(16).padStart(2, '0');

    return `#${channel(red)}${channel(green)}${channel(blue)}`;
}

const PALETTE_HEX = new Set(P.map((colour) => toHex(colour.r, colour.g, colour.b)));

/**
 * Count unique colours in a decoded PNG.
 * Fully transparent pixels count as a single colour; otherwise the exact RGBA
 * value is used, so different alpha levels count as different colours.
 * @param {PNG} png - Decoded PNG
 * @returns {number} Number of unique colours
 */
function countUniqueColours(png) {
    const colours = new Set();

    for (let i = 0; i < png.data.length; i += 4) {
        const alpha = png.data[i + 3];
        if (alpha === 0) {
            colours.add('transparent');
        } else {
            colours.add(`${png.data[i]},${png.data[i + 1]},${png.data[i + 2]},${alpha}`);
        }
    }

    return colours.size;
}

const ENTRIES = flattenEntries(ASSETS);
const EFFECT_ENTRIES = flattenEffects(ASSETS);
const AVATAR_ENTRIES = ASSETS.avatars || [];
const SFX_ENTRIES = Object.keys(ASSETS.sfx || {}).map((name) => ({name, ...ASSETS.sfx[name]}));

/**
 * Parse the RIFF/WAVE header and data chunk of a WAV file.
 * @param {Buffer} buffer - WAV file bytes
 * @returns {{sampleRate: number, channels: number, bitsPerSample: number, dataBytes: number, durationMs: number}} Header summary
 */
function readWav(buffer) {
    if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
        throw new Error('not a RIFF/WAVE file');
    }
    if (buffer.toString('ascii', 12, 16) !== 'fmt ' || buffer.readUInt16LE(20) !== 1) {
        throw new Error('not a PCM fmt chunk');
    }

    const channels = buffer.readUInt16LE(22);
    const sampleRate = buffer.readUInt32LE(24);
    const bitsPerSample = buffer.readUInt16LE(34);

    if (buffer.toString('ascii', 36, 40) !== 'data') {
        throw new Error('missing data chunk');
    }

    const dataBytes = buffer.readUInt32LE(40);
    const bytesPerSample = channels * (bitsPerSample / 8);

    return {
        sampleRate,
        channels,
        bitsPerSample,
        dataBytes,
        durationMs: (dataBytes / bytesPerSample / sampleRate) * 1000
    };
}

describe('Module 00 — Asset Manifest', () => {
    describe('manifest shape', () => {
        it('covers exactly the 13 card types from constants plus back', () => {
            expect(CARD_TYPE_IDS).toHaveLength(13);
            expect(Object.keys(ASSETS.cards).sort()).toEqual(CARD_TYPE_IDS);
            expect(ASSETS.back).toBeTruthy();
        });

        it('has the avatars, cards, back, table and effects sections', () => {
            expect(Object.keys(ASSETS).sort()).toEqual([
                'avatars',
                'back',
                'cards',
                'effects',
                'sfx',
                'table'
            ]);
        });

        it('every entry has src, width and height', () => {
            const entries = flattenEntries(ASSETS);
            expect(entries).toHaveLength(13 * 2 + 2);

            entries.forEach((entry) => {
                expect(typeof entry.src, entry.name).toBe('string');
                expect(entry.src.length, entry.name).toBeGreaterThan(0);
                expect(typeof entry.width, entry.name).toBe('number');
                expect(typeof entry.height, entry.name).toBe('number');
            });
        });

        it('every card has a face and an icon entry', () => {
            CARD_TYPE_IDS.forEach((type) => {
                expect(Object.keys(ASSETS.cards[type]).sort(), type).toEqual(['face', 'icon']);
            });
        });

        it('has a table entry of the same shape as the card images', () => {
            expect(ASSETS.table).toBeTruthy();
            expect(Object.keys(ASSETS.table).sort()).toEqual(['height', 'src', 'width']);
        });
    });

    describe('declared paths and base dimensions', () => {
        it('points every face at assets/cards/<type>.png', () => {
            CARD_TYPE_IDS.forEach((type) => {
                expect(ASSETS.cards[type].face.src).toBe(`assets/cards/${type}.png`);
            });
        });

        it('points every icon at assets/icons/<type>.png', () => {
            CARD_TYPE_IDS.forEach((type) => {
                expect(ASSETS.cards[type].icon.src).toBe(`assets/icons/${type}.png`);
            });
        });

        it('declares 80x112 faces, 32x32 icons and an 80x112 back', () => {
            CARD_TYPE_IDS.forEach((type) => {
                expect(ASSETS.cards[type].face.width, type).toBe(FACE_WIDTH);
                expect(ASSETS.cards[type].face.height, type).toBe(FACE_HEIGHT);
                expect(ASSETS.cards[type].icon.width, type).toBe(ICON_WIDTH);
                expect(ASSETS.cards[type].icon.height, type).toBe(ICON_HEIGHT);
            });
            expect(ASSETS.back.src).toBe('assets/cards/back.png');
            expect(ASSETS.back.width).toBe(BACK_WIDTH);
            expect(ASSETS.back.height).toBe(BACK_HEIGHT);
        });

        it('declares a 64x64 table tile under assets/table/', () => {
            expect(ASSETS.table.src).toMatch(/^assets\/table\/[a-z]+\.png$/);
            expect(ASSETS.table.width).toBe(TABLE_WIDTH);
            expect(ASSETS.table.height).toBe(TABLE_HEIGHT);
        });
    });

    describe('files on disk', () => {
        it('has a PNG file for every manifest entry', () => {
            ENTRIES.forEach((entry) => {
                expect(fs.existsSync(path.join(REPO_ROOT, entry.src)), entry.src).toBe(true);
            });
        });

        it('has the table tile on disk at the declared 64x64 size', () => {
            const png = PNG.sync.read(fs.readFileSync(path.join(REPO_ROOT, ASSETS.table.src)));
            expect({width: png.width, height: png.height}).toEqual({
                width: TABLE_WIDTH,
                height: TABLE_HEIGHT
            });
            expect(countUniqueColours(png)).toBeLessThanOrEqual(MAX_UNIQUE_COLOURS);
        });

        it('has PNG dimensions matching the manifest for every entry', () => {
            ENTRIES.forEach((entry) => {
                const png = PNG.sync.read(fs.readFileSync(path.join(REPO_ROOT, entry.src)));
                expect({width: png.width, height: png.height}, entry.name).toEqual({
                    width: entry.width,
                    height: entry.height
                });
            });
        });

        it(`uses at most ${MAX_UNIQUE_COLOURS} unique colours per image`, () => {
            ENTRIES.forEach((entry) => {
                const png = PNG.sync.read(fs.readFileSync(path.join(REPO_ROOT, entry.src)));
                expect(countUniqueColours(png), entry.name).toBeLessThanOrEqual(MAX_UNIQUE_COLOURS);
            });
        });
    });

    describe('effect sheets', () => {
        it('declares exactly the five phase-2 effects', () => {
            expect(Object.keys(ASSETS.effects).sort()).toEqual([...EFFECT_NAMES].sort());
        });

        it('has one 80x112 frame strip per effect with a duration', () => {
            EFFECT_ENTRIES.forEach((entry) => {
                expect(entry.src, entry.name).toBe(`assets/effects/${entry.name}.png`);
                expect(entry.frameWidth, entry.name).toBe(EFFECT_FRAME_WIDTH);
                expect(entry.frameHeight, entry.name).toBe(EFFECT_FRAME_HEIGHT);
                expect(entry.frames, entry.name).toBe(EFFECT_FRAMES[entry.name]);
                expect(entry.duration, entry.name).toBe(EFFECT_DURATIONS[entry.name]);
            });
        });

        it('has a decodable PNG with frames x 80 by 112 dimensions for every effect', () => {
            EFFECT_ENTRIES.forEach((entry) => {
                const file = path.join(REPO_ROOT, entry.src);
                expect(fs.existsSync(file), entry.src).toBe(true);

                const png = PNG.sync.read(fs.readFileSync(file));
                expect({width: png.width, height: png.height}, entry.name).toEqual({
                    width: entry.frames * EFFECT_FRAME_WIDTH,
                    height: EFFECT_FRAME_HEIGHT
                });
            });
        });

        it('ends every one-shot effect on a fully transparent frame', () => {
            EFFECT_ENTRIES.forEach((entry) => {
                const png = PNG.sync.read(fs.readFileSync(path.join(REPO_ROOT, entry.src)));
                const startColumn = (entry.frames - 1) * EFFECT_FRAME_WIDTH;
                let opaque = 0;

                for (let y = 0; y < png.height; y += 1) {
                    for (let x = startColumn; x < png.width; x += 1) {
                        if (png.data[(y * png.width + x) * 4 + 3] !== 0) {
                            opaque += 1;
                        }
                    }
                }

                expect(opaque, entry.name).toBe(0);
            });
        });

        it('keeps every effect sheet palette-clean with hard alpha', () => {
            const offenders = [];

            EFFECT_ENTRIES.forEach((entry) => {
                const png = PNG.sync.read(fs.readFileSync(path.join(REPO_ROOT, entry.src)));
                expect(countUniqueColours(png), entry.name).toBeLessThanOrEqual(MAX_UNIQUE_COLOURS);

                for (let i = 0; i < png.data.length; i += 4) {
                    const alpha = png.data[i + 3];
                    if (alpha !== 0 && alpha !== 255) {
                        offenders.push(`${entry.name} alpha ${alpha}`);
                        continue;
                    }
                    if (alpha === 0) {
                        continue;
                    }
                    const hex = toHex(png.data[i], png.data[i + 1], png.data[i + 2]);
                    if (!PALETTE_HEX.has(hex)) {
                        offenders.push(`${entry.name} ${hex}`);
                    }
                }
            });

            expect(offenders).toEqual([]);
        });
    });

    describe('avatar set', () => {
        it(`declares exactly ${AVATAR_COUNT} avatars of ${AVATAR_SIZE}px`, () => {
            expect(ASSETS.avatars).toHaveLength(AVATAR_COUNT);

            AVATAR_ENTRIES.forEach((entry, index) => {
                expect(entry.src).toBe(`assets/avatars/avatar_${index + 1}.png`);
                expect(entry.size).toBe(AVATAR_SIZE);
            });
        });

        it('has a decodable 48x48 PNG on disk for every avatar', () => {
            AVATAR_ENTRIES.forEach((entry) => {
                const file = path.join(REPO_ROOT, entry.src);
                expect(fs.existsSync(file), entry.src).toBe(true);

                const png = PNG.sync.read(fs.readFileSync(file));
                expect({width: png.width, height: png.height}, entry.src).toEqual({
                    width: AVATAR_SIZE,
                    height: AVATAR_SIZE
                });
            });
        });

        it(`uses at most ${MAX_UNIQUE_COLOURS} palette colours with hard alpha per avatar`, () => {
            AVATAR_ENTRIES.forEach((entry) => {
                const png = PNG.sync.read(fs.readFileSync(path.join(REPO_ROOT, entry.src)));
                expect(countUniqueColours(png), entry.src).toBeLessThanOrEqual(MAX_UNIQUE_COLOURS);

                for (let i = 0; i < png.data.length; i += 4) {
                    const alpha = png.data[i + 3];
                    expect([0, 255], `${entry.src} alpha`).toContain(alpha);
                    if (alpha === 0) {
                        continue;
                    }
                    const hex = toHex(png.data[i], png.data[i + 1], png.data[i + 2]);
                    expect(PALETTE_HEX.has(hex), `${entry.src} ${hex}`).toBe(true);
                }
            });
        });
    });

    describe('sfx set', () => {
        it('declares exactly the nine phase-4 sound effects', () => {
            expect(Object.keys(ASSETS.sfx).sort()).toEqual([...SFX_NAMES].sort());
        });

        it('points every effect at assets/sfx/<name>.wav with a declared duration', () => {
            SFX_ENTRIES.forEach((entry) => {
                expect(entry.src, entry.name).toBe(`assets/sfx/${entry.name}.wav`);
                expect(entry.duration, entry.name).toBe(SFX_DURATIONS[entry.name]);
                expect(entry.duration, entry.name).toBeGreaterThanOrEqual(100);
                expect(entry.duration, entry.name).toBeLessThanOrEqual(900);
            });
        });

        it('has a valid mono 16-bit 22050 Hz WAV on disk for every effect', () => {
            SFX_ENTRIES.forEach((entry) => {
                const file = path.join(REPO_ROOT, entry.src);
                expect(fs.existsSync(file), entry.src).toBe(true);

                const wav = readWav(fs.readFileSync(file));
                expect(wav.sampleRate, entry.name).toBe(SFX_SAMPLE_RATE);
                expect(wav.channels, entry.name).toBe(1);
                expect(wav.bitsPerSample, entry.name).toBe(16);
                expect(wav.dataBytes, entry.name).toBeGreaterThan(0);
            });
        });

        it('keeps every WAV within 15% of its declared duration', () => {
            SFX_ENTRIES.forEach((entry) => {
                const wav = readWav(fs.readFileSync(path.join(REPO_ROOT, entry.src)));
                const ratio = wav.durationMs / entry.duration;

                expect(
                    ratio,
                    `${entry.name}: ${wav.durationMs}ms vs ${entry.duration}ms`
                ).toBeGreaterThanOrEqual(1 - SFX_DURATION_TOLERANCE);
                expect(
                    ratio,
                    `${entry.name}: ${wav.durationMs}ms vs ${entry.duration}ms`
                ).toBeLessThanOrEqual(1 + SFX_DURATION_TOLERANCE);
            });
        });

        it('has distinct, non-silent PCM data per effect', () => {
            const fingerprints = new Set();

            SFX_ENTRIES.forEach((entry) => {
                const buffer = fs.readFileSync(path.join(REPO_ROOT, entry.src));
                const data = buffer.subarray(44);
                let energy = 0;
                const fingerprint = [];

                for (let i = 0; i < data.length; i += 2) {
                    const sample = data.readInt16LE(i);
                    energy += Math.abs(sample);
                }
                for (let i = 0; i < Math.min(64, data.length); i += 2) {
                    fingerprint.push(data.readInt16LE(i));
                }

                expect(energy, entry.name).toBeGreaterThan(0);
                fingerprints.add(fingerprint.join(','));
            });

            expect(fingerprints.size).toBe(SFX_ENTRIES.length);
        });
    });

    describe('manifest immutability', () => {
        it('is frozen at every level', () => {
            expect(Object.isFrozen(ASSETS)).toBe(true);
            expect(Object.isFrozen(ASSETS.cards)).toBe(true);
            expect(Object.isFrozen(ASSETS.back)).toBe(true);
            expect(Object.isFrozen(ASSETS.table)).toBe(true);
            expect(Object.isFrozen(ASSETS.effects)).toBe(true);
            expect(Object.isFrozen(ASSETS.avatars)).toBe(true);
            expect(Object.isFrozen(ASSETS.sfx)).toBe(true);

            AVATAR_ENTRIES.forEach((entry) => {
                expect(Object.isFrozen(entry), entry.src).toBe(true);
            });

            EFFECT_NAMES.forEach((name) => {
                expect(Object.isFrozen(ASSETS.effects[name]), name).toBe(true);
            });

            SFX_NAMES.forEach((name) => {
                expect(Object.isFrozen(ASSETS.sfx[name]), name).toBe(true);
            });

            CARD_TYPE_IDS.forEach((type) => {
                expect(Object.isFrozen(ASSETS.cards[type]), type).toBe(true);
                expect(Object.isFrozen(ASSETS.cards[type].face), type).toBe(true);
                expect(Object.isFrozen(ASSETS.cards[type].icon), type).toBe(true);
            });
        });

        it('throws on mutation in strict mode and keeps the original values', () => {
            const originalSrc = ASSETS.cards.defuse.face.src;

            expect(() => {
                ASSETS.cards.defuse.face.src = 'assets/cards/hacked.png';
            }).toThrow(TypeError);
            expect(() => {
                ASSETS.cards.defuse.face.width = 1;
            }).toThrow(TypeError);
            expect(() => {
                ASSETS.cards.skip = null;
            }).toThrow(TypeError);
            expect(() => {
                ASSETS.back = null;
            }).toThrow(TypeError);
            expect(() => {
                ASSETS.table = null;
            }).toThrow(TypeError);
            expect(() => {
                ASSETS.effects = null;
            }).toThrow(TypeError);
            expect(() => {
                ASSETS.sfx = null;
            }).toThrow(TypeError);
            expect(() => {
                ASSETS.sfx.explode.duration = 1;
            }).toThrow(TypeError);
            expect(() => {
                ASSETS.avatars = null;
            }).toThrow(TypeError);
            expect(() => {
                ASSETS.effects.explosion.frames = 1;
            }).toThrow(TypeError);
            expect(() => {
                ASSETS.table.src = 'assets/table/hacked.png';
            }).toThrow(TypeError);

            expect(ASSETS.cards.defuse.face.src).toBe(originalSrc);
            expect(ASSETS.cards.skip).toBeTruthy();
            expect(ASSETS.back).toBeTruthy();
            expect(ASSETS.table).toBeTruthy();
            expect(ASSETS.effects).toBeTruthy();
            expect(ASSETS.sfx).toBeTruthy();
        });
    });
});
