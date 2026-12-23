import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {PNG} from 'pngjs';
import {nearestColour, parsePalette} from './quantise.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PALETTE_FILE = path.join(REPO_ROOT, 'assets/palette/endesga32.hex');
const FACE_WIDTH = 80;
const FACE_HEIGHT = 112;
const ICON_SIZE = 32;
const CROP_START_ROW = 0;
const CROP_END_ROW = 80;
const ALPHA_THRESHOLD = 128;
const OUTLINE = {r: 0x18, g: 0x14, b: 0x25};

function setIconPixel(png, x, y, colour) {
    const offset = (y * ICON_SIZE + x) * 4;
    png.data[offset] = colour.r;
    png.data[offset + 1] = colour.g;
    png.data[offset + 2] = colour.b;
    png.data[offset + 3] = 255;
}

/**
 * Box-average the cropped face into a 32×32 icon, snapping to the palette and
 * replacing edge pixels with the outline colour.
 * @param {PNG} face - Decoded 80×112 face
 * @param {Array<{r: number, g: number, b: number}>} palette - Palette entries
 * @returns {PNG} 32×32 icon draft
 */
export function downsampleFace(face, palette) {
    const icon = new PNG({width: ICON_SIZE, height: ICON_SIZE});
    const cropHeight = CROP_END_ROW - CROP_START_ROW;
    const scaleX = FACE_WIDTH / ICON_SIZE;
    const scaleY = cropHeight / ICON_SIZE;
    const opaque = new Array(ICON_SIZE * ICON_SIZE).fill(false);
    const colours = new Set();
    let outlineSeen = false;

    for (let ty = 0; ty < ICON_SIZE; ty += 1) {
        const sourceYStart = CROP_START_ROW + Math.floor(ty * scaleY);
        const sourceYEnd = CROP_START_ROW + Math.floor((ty + 1) * scaleY);

        for (let tx = 0; tx < ICON_SIZE; tx += 1) {
            const sourceXStart = Math.floor(tx * scaleX);
            const sourceXEnd = Math.floor((tx + 1) * scaleX);
            let red = 0;
            let green = 0;
            let blue = 0;
            let alpha = 0;
            let count = 0;

            for (let sy = sourceYStart; sy < sourceYEnd; sy += 1) {
                for (let sx = sourceXStart; sx < sourceXEnd; sx += 1) {
                    const offset = (sy * FACE_WIDTH + sx) * 4;
                    red += face.data[offset];
                    green += face.data[offset + 1];
                    blue += face.data[offset + 2];
                    alpha += face.data[offset + 3];
                    count += 1;
                }
            }

            const targetOffset = (ty * ICON_SIZE + tx) * 4;

            if (alpha / count >= ALPHA_THRESHOLD) {
                const colour = nearestColour(
                    {r: red / count, g: green / count, b: blue / count},
                    palette
                );
                icon.data[targetOffset] = colour.r;
                icon.data[targetOffset + 1] = colour.g;
                icon.data[targetOffset + 2] = colour.b;
                icon.data[targetOffset + 3] = 255;
                opaque[ty * ICON_SIZE + tx] = true;
                colours.add(`${colour.r},${colour.g},${colour.b}`);

                if (colour.r === OUTLINE.r && colour.g === OUTLINE.g && colour.b === OUTLINE.b) {
                    outlineSeen = true;
                }
            } else {
                icon.data[targetOffset] = 0;
                icon.data[targetOffset + 1] = 0;
                icon.data[targetOffset + 2] = 0;
                icon.data[targetOffset + 3] = 0;
            }
        }
    }

    for (let y = 0; y < ICON_SIZE; y += 1) {
        for (let x = 0; x < ICON_SIZE; x += 1) {
            const index = y * ICON_SIZE + x;
            if (!opaque[index]) {
                continue;
            }

            const neighbours = [
                [x - 1, y],
                [x + 1, y],
                [x, y - 1],
                [x, y + 1]
            ];
            const touchesTransparency = neighbours.some(([nx, ny]) => {
                if (nx < 0 || ny < 0 || nx >= ICON_SIZE || ny >= ICON_SIZE) {
                    return false;
                }

                return !opaque[ny * ICON_SIZE + nx];
            });

            if (touchesTransparency) {
                setIconPixel(icon, x, y, OUTLINE);
                outlineSeen = true;
            }
        }
    }

    const fullyOpaque = opaque.every(Boolean);

    if (!outlineSeen && fullyOpaque && colours.size > 1) {
        for (let x = 0; x < ICON_SIZE; x += 1) {
            setIconPixel(icon, x, 0, OUTLINE);
            setIconPixel(icon, x, ICON_SIZE - 1, OUTLINE);
        }

        for (let y = 0; y < ICON_SIZE; y += 1) {
            setIconPixel(icon, 0, y, OUTLINE);
            setIconPixel(icon, ICON_SIZE - 1, y, OUTLINE);
        }
    }

    return icon;
}

function countColours(png) {
    const colours = new Set();

    for (let offset = 0; offset < png.data.length; offset += 4) {
        if (png.data[offset + 3] === 0) {
            colours.add('transparent');
        } else {
            colours.add(`${png.data[offset]},${png.data[offset + 1]},${png.data[offset + 2]}`);
        }
    }

    return colours.size;
}

function verifyIcon(png, palette) {
    if (png.width !== ICON_SIZE || png.height !== ICON_SIZE) {
        throw new Error(
            `output dimensions ${png.width}×${png.height} do not match ${ICON_SIZE}×${ICON_SIZE}`
        );
    }

    const allowed = new Set(palette.map((colour) => `${colour.r},${colour.g},${colour.b}`));

    for (let offset = 0; offset < png.data.length; offset += 4) {
        const alpha = png.data[offset + 3];

        if (alpha === 0) {
            continue;
        }

        if (alpha !== 255) {
            throw new Error(`output pixel has semi-transparent alpha ${alpha}`);
        }

        const key = `${png.data[offset]},${png.data[offset + 1]},${png.data[offset + 2]}`;
        if (!allowed.has(key)) {
            throw new Error(`output pixel ${key} is not in the palette`);
        }
    }
}

function main(argv) {
    const [inputArg, outputArg] = argv;

    if (!inputArg || !outputArg) {
        process.stderr.write('usage: node scripts/icon-from-face.js <face.png> <icon.png>\n');
        process.exitCode = 1;
        return;
    }

    const inputPath = path.resolve(inputArg);
    const outputPath = path.resolve(outputArg);

    try {
        const palette = parsePalette(fs.readFileSync(PALETTE_FILE, 'utf8'));
        const face = PNG.sync.read(fs.readFileSync(inputPath));

        if (face.width !== FACE_WIDTH || face.height !== FACE_HEIGHT) {
            throw new Error(
                `face must be exactly ${FACE_WIDTH}×${FACE_HEIGHT}, got ${face.width}×${face.height}`
            );
        }

        const icon = downsampleFace(face, palette);
        fs.mkdirSync(path.dirname(outputPath), {recursive: true});
        fs.writeFileSync(outputPath, PNG.sync.write(icon));
        const written = PNG.sync.read(fs.readFileSync(outputPath));
        verifyIcon(written, palette);
        process.stdout.write(
            `icon draft: ${inputPath} → ${outputPath} (${countColours(written)} colours)\n`
        );
    } catch (error) {
        process.stderr.write(`icon-from-face: ${error.message}\n`);
        process.exitCode = 1;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main(process.argv.slice(2));
}
