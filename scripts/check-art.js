import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {PNG} from 'pngjs';
import {parsePalette} from './quantise.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PALETTE_FILE = path.join(REPO_ROOT, 'assets/palette/endesga32.hex');
const OUTLINE_HEX = '#181425';
const MAX_UNIQUE_COLOURS = 32;
const MAX_REPORTED_OFF_PALETTE = 5;

const DIMENSION_RULES = [
    {pattern: /(?:^|\/)assets\/cards\/[^/]+\.png$/, width: 80, height: 112},
    {pattern: /(?:^|\/)assets\/icons\/[^/]+\.png$/, width: 32, height: 32},
    {pattern: /(?:^|\/)assets\/table\/[^/]+\.png$/, width: 64, height: 64}
];

/**
 * Format an RGB triple as a lowercase hex colour.
 * @param {number} red - Red channel
 * @param {number} green - Green channel
 * @param {number} blue - Blue channel
 * @returns {string} `#rrggbb`
 */
function toHex(red, green, blue) {
    const channel = (value) => value.toString(16).padStart(2, '0');

    return `#${channel(red)}${channel(green)}${channel(blue)}`;
}

/**
 * Look up the expected dimensions for an asset path.
 * @param {string} file - Absolute asset path
 * @returns {{width: number, height: number}|null} Expected size, or null when unknown
 */
export function expectedDimensions(file) {
    const normalised = file.split(path.sep).join('/');
    const rule = DIMENSION_RULES.find((candidate) => candidate.pattern.test(normalised));

    return rule ? {width: rule.width, height: rule.height} : null;
}

function formatOffPalette(offPalette) {
    const shown = offPalette.slice(0, MAX_REPORTED_OFF_PALETTE).join(', ');
    const hidden = offPalette.length - MAX_REPORTED_OFF_PALETTE;

    return hidden > 0 ? `${shown} (and ${hidden} more)` : shown;
}

/**
 * Validate a decoded PNG against the art style guide.
 * @param {PNG} png - Decoded PNG
 * @param {Array<{r: number, g: number, b: number}>} palette - Palette entries
 * @param {{width: number, height: number}|null} expected - Expected dimensions, or null
 * @returns {{failures: string[], warnings: string[], colourCount: number}} Check results
 */
export function checkPng(png, palette, expected) {
    const colours = new Set();
    const allowed = new Set(palette.map((colour) => toHex(colour.r, colour.g, colour.b)));
    const offPalette = new Set();
    let outlineSeen = false;
    let semiTransparent = 0;

    for (let i = 0; i < png.data.length; i += 4) {
        const red = png.data[i];
        const green = png.data[i + 1];
        const blue = png.data[i + 2];
        const alpha = png.data[i + 3];

        if (alpha === 0) {
            colours.add('transparent');
            continue;
        }

        const hex = toHex(red, green, blue);
        colours.add(hex);

        if (alpha !== 255) {
            semiTransparent += 1;
        }

        if (!allowed.has(hex)) {
            offPalette.add(hex);
        }

        if (hex === OUTLINE_HEX) {
            outlineSeen = true;
        }
    }

    if (!expected) {
        return {
            failures: [],
            warnings: ['unknown asset path; checked PNG decoding only'],
            colourCount: colours.size
        };
    }

    const failures = [];

    if (png.width !== expected.width || png.height !== expected.height) {
        failures.push(
            `dimensions ${png.width}×${png.height} do not match expected ${expected.width}×${expected.height}`
        );
    }

    if (colours.size > MAX_UNIQUE_COLOURS) {
        failures.push(
            `${MAX_UNIQUE_COLOURS}-colour limit exceeded: ${colours.size} unique colours`
        );
    }

    if (offPalette.size > 0) {
        failures.push(`off-palette colours: ${formatOffPalette([...offPalette])}`);
    }

    if (semiTransparent > 0) {
        failures.push(`semi-transparent pixels: ${semiTransparent} (alpha must be 0 or 255)`);
    }

    if (!outlineSeen) {
        failures.push(`missing outline colour ${OUTLINE_HEX}`);
    }

    return {failures, warnings: [], colourCount: colours.size};
}

function reportFailure(file, failures) {
    process.stdout.write(`✗ ${file}\n`);
    failures.forEach((failure) => process.stdout.write(`  - ${failure}\n`));
}

function inspectFile(file, palette) {
    const resolved = path.resolve(file);
    let png;

    try {
        png = PNG.sync.read(fs.readFileSync(resolved));
    } catch (error) {
        const reason = error.code === 'ENOENT' ? 'cannot read file' : 'cannot decode PNG';
        reportFailure(file, [`${reason}: ${error.message}`]);
        return false;
    }

    const result = checkPng(png, palette, expectedDimensions(resolved));
    result.warnings.forEach((warning) => process.stdout.write(`! ${file}: ${warning}\n`));

    if (result.failures.length > 0) {
        reportFailure(file, result.failures);
        return false;
    }

    process.stdout.write(`✓ ${file} (${png.width}×${png.height}, ${result.colourCount} colours)\n`);
    return true;
}

function main(argv) {
    if (argv.length === 0) {
        process.stderr.write('usage: node scripts/check-art.js <file.png> [more.png...]\n');
        process.exitCode = 1;
        return;
    }

    let palette;

    try {
        palette = parsePalette(fs.readFileSync(PALETTE_FILE, 'utf8'));
    } catch (error) {
        process.stderr.write(`check-art: ${error.message}\n`);
        process.exitCode = 1;
        return;
    }

    const failed = argv.filter((file) => !inspectFile(file, palette)).length;

    if (failed > 0) {
        process.exitCode = 1;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main(process.argv.slice(2));
}
