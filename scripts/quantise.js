import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {PNG} from 'pngjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PALETTE_FILE = path.join(REPO_ROOT, 'assets/palette/endesga32.hex');
const PALETTE_SIZE = 32;
const HEX_PATTERN = /^#[0-9a-f]{6}$/;
const ALPHA_THRESHOLD = 128;

/**
 * Parse an Endesga-style palette file into RGB entries.
 * @param {string} text - Palette file contents
 * @returns {Array<{r: number, g: number, b: number}>} Palette in file order
 */
export function parsePalette(text) {
    const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0);

    if (lines.length !== PALETTE_SIZE) {
        throw new Error(
            `palette must contain exactly ${PALETTE_SIZE} entries, found ${lines.length}`
        );
    }

    return lines.map((line, index) => {
        if (!HEX_PATTERN.test(line)) {
            throw new Error(`invalid hex colour at palette line ${index + 1}: ${line}`);
        }

        return {
            r: parseInt(line.slice(1, 3), 16),
            g: parseInt(line.slice(3, 5), 16),
            b: parseInt(line.slice(5, 7), 16)
        };
    });
}

/**
 * Find the palette colour nearest to an RGB value by Euclidean distance.
 * Ties resolve to the lower palette index because only strictly closer colours win.
 * @param {{r: number, g: number, b: number}} rgb - Source colour
 * @param {Array<{r: number, g: number, b: number}>} palette - Palette entries
 * @returns {{r: number, g: number, b: number}} Nearest palette colour
 */
export function nearestColour(rgb, palette) {
    let nearest = palette[0];
    let nearestDistance = Infinity;

    palette.forEach((colour) => {
        const distance =
            (colour.r - rgb.r) ** 2 + (colour.g - rgb.g) ** 2 + (colour.b - rgb.b) ** 2;
        if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = colour;
        }
    });

    return nearest;
}

/**
 * Quantise a decoded PNG in place, flattening alpha and snapping RGB to the palette.
 * @param {PNG} png - Decoded PNG, mutated in place
 * @param {Array<{r: number, g: number, b: number}>} palette - Palette entries
 * @returns {{changed: number, uniqueColours: number}} Change count and distinct output colours
 */
export function quantisePng(png, palette) {
    const colours = new Set();
    let changed = 0;

    for (let i = 0; i < png.data.length; i += 4) {
        const red = png.data[i];
        const green = png.data[i + 1];
        const blue = png.data[i + 2];
        const alpha = png.data[i + 3];
        let outRed = 0;
        let outGreen = 0;
        let outBlue = 0;
        let outAlpha = 0;

        if (alpha >= ALPHA_THRESHOLD) {
            const colour = nearestColour({r: red, g: green, b: blue}, palette);
            outRed = colour.r;
            outGreen = colour.g;
            outBlue = colour.b;
            outAlpha = 255;
            colours.add(`${outRed},${outGreen},${outBlue}`);
        } else {
            colours.add('transparent');
        }

        if (outRed !== red || outGreen !== green || outBlue !== blue || outAlpha !== alpha) {
            changed += 1;
        }

        png.data[i] = outRed;
        png.data[i + 1] = outGreen;
        png.data[i + 2] = outBlue;
        png.data[i + 3] = outAlpha;
    }

    return {changed, uniqueColours: colours.size};
}

function verifyOutput(png, palette, expectedWidth, expectedHeight) {
    if (png.width !== expectedWidth || png.height !== expectedHeight) {
        throw new Error(
            `output dimensions ${png.width}x${png.height} do not match ${expectedWidth}x${expectedHeight}`
        );
    }

    const allowed = new Set(palette.map((colour) => `${colour.r},${colour.g},${colour.b}`));

    for (let i = 0; i < png.data.length; i += 4) {
        const alpha = png.data[i + 3];
        if (alpha === 0) {
            if (png.data[i] !== 0 || png.data[i + 1] !== 0 || png.data[i + 2] !== 0) {
                throw new Error('transparent output pixel is not black');
            }
        } else if (alpha === 255) {
            const key = `${png.data[i]},${png.data[i + 1]},${png.data[i + 2]}`;
            if (!allowed.has(key)) {
                throw new Error(`output pixel ${key} is not in the palette`);
            }
        } else {
            throw new Error(`output pixel has semi-transparent alpha ${alpha}`);
        }
    }
}

function main(argv) {
    const [inputArg, outputArg] = argv;

    if (!inputArg) {
        process.stderr.write('usage: node scripts/quantise.js <in.png> [out.png]\n');
        process.exitCode = 1;
        return;
    }

    const inputPath = path.resolve(inputArg);
    const outputPath = outputArg ? path.resolve(outputArg) : inputPath;

    try {
        const palette = parsePalette(fs.readFileSync(PALETTE_FILE, 'utf8'));
        const png = PNG.sync.read(fs.readFileSync(inputPath));
        const {width, height} = png;
        const {changed, uniqueColours} = quantisePng(png, palette);
        fs.writeFileSync(outputPath, PNG.sync.write(png));
        verifyOutput(PNG.sync.read(fs.readFileSync(outputPath)), palette, width, height);
        process.stdout.write(
            `quantised ${inputPath} → ${outputPath}: ${changed} px changed, ${uniqueColours} unique colours\n`
        );
    } catch (error) {
        process.stderr.write(`quantise: ${error.message}\n`);
        process.exitCode = 1;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main(process.argv.slice(2));
}
