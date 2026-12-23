import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parsePalette} from '../quantise.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export const PALETTE_FILE = path.join(REPO_ROOT, 'assets/palette/endesga32.hex');

/**
 * Load and validate a `.hex` palette file.
 * @param {string} [file] - Palette path, defaults to Endesga 32
 * @returns {Array<{r: number, g: number, b: number}>} Palette in file order
 */
export function loadPalette(file = PALETTE_FILE) {
    return parsePalette(fs.readFileSync(file, 'utf8'));
}

export const P = loadPalette();

export const OUTLINE_INDEX = 26;

export const OUTLINE = P[OUTLINE_INDEX - 1];

/**
 * Resolve a one-based art palette index from the style guide.
 * @param {number} index - Palette index in the range 1–32
 * @returns {{r: number, g: number, b: number}} Palette colour
 */
export function colour(index) {
    const entry = P[index - 1];

    if (!entry) {
        throw new Error(`palette index out of range: ${index}`);
    }

    return entry;
}

export default P;
