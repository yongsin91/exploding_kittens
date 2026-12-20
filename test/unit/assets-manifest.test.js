import {describe, it, expect} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {PNG} from 'pngjs';
import {CARD_TYPES} from '../../js/modules/01-constants.js';
import ASSETS from '../../js/modules/00-assets.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const FACE_WIDTH = 80;
const FACE_HEIGHT = 112;
const ICON_WIDTH = 32;
const ICON_HEIGHT = 32;
const BACK_WIDTH = 80;
const BACK_HEIGHT = 112;
const TABLE_WIDTH = 64;
const TABLE_HEIGHT = 64;
const MAX_UNIQUE_COLOURS = 32;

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

describe('Module 00 — Asset Manifest', () => {
    describe('manifest shape', () => {
        it('covers exactly the 13 card types from constants plus back', () => {
            expect(CARD_TYPE_IDS).toHaveLength(13);
            expect(Object.keys(ASSETS.cards).sort()).toEqual(CARD_TYPE_IDS);
            expect(ASSETS.back).toBeTruthy();
        });

        it('has the cards, back and table sections', () => {
            expect(Object.keys(ASSETS).sort()).toEqual(['back', 'cards', 'table']);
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

    describe('manifest immutability', () => {
        it('is frozen at every level', () => {
            expect(Object.isFrozen(ASSETS)).toBe(true);
            expect(Object.isFrozen(ASSETS.cards)).toBe(true);
            expect(Object.isFrozen(ASSETS.back)).toBe(true);
            expect(Object.isFrozen(ASSETS.table)).toBe(true);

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
                ASSETS.table.src = 'assets/table/hacked.png';
            }).toThrow(TypeError);

            expect(ASSETS.cards.defuse.face.src).toBe(originalSrc);
            expect(ASSETS.cards.skip).toBeTruthy();
            expect(ASSETS.back).toBeTruthy();
            expect(ASSETS.table).toBeTruthy();
        });
    });
});
