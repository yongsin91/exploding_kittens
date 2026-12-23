import {describe, it, expect, beforeEach, afterEach} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {PNG} from 'pngjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = path.join(REPO_ROOT, 'scripts/icon-from-face.js');
const PALETTE_FILE = path.join(REPO_ROOT, 'assets/palette/endesga32.hex');

const FACE_WIDTH = 80;
const FACE_HEIGHT = 112;
const ICON_SIZE = 32;
const RED = [190, 74, 47];
const OUTLINE = [24, 20, 37];
const TRANSPARENT = [0, 0, 0, 0];

let tmpDir;
let palette;

function loadPalette() {
    return fs
        .readFileSync(PALETTE_FILE, 'utf8')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .map((line) => [
            parseInt(line.slice(1, 3), 16),
            parseInt(line.slice(3, 5), 16),
            parseInt(line.slice(5, 7), 16)
        ]);
}

function writePng(file, width, height, pixels) {
    fs.mkdirSync(path.dirname(file), {recursive: true});
    const png = new PNG({width, height});

    for (let index = 0; index < width * height; index += 1) {
        const pixel = pixels[index] || TRANSPARENT;
        png.data[index * 4] = pixel[0];
        png.data[index * 4 + 1] = pixel[1];
        png.data[index * 4 + 2] = pixel[2];
        png.data[index * 4 + 3] = pixel[3] === undefined ? 255 : pixel[3];
    }

    fs.writeFileSync(file, PNG.sync.write(png));
}

function solidFace(file, colour) {
    const pixels = Array.from({length: FACE_WIDTH * FACE_HEIGHT}, () => [...colour, 255]);
    writePng(file, FACE_WIDTH, FACE_HEIGHT, pixels);
}

function facePath(name) {
    return path.join(tmpDir, 'cards', name);
}

function iconPath(name) {
    return path.join(tmpDir, 'icons', name);
}

function runScript(args) {
    return spawnSync(process.execPath, [SCRIPT, ...args], {encoding: 'utf8'});
}

function combinedOutput(result) {
    return `${result.stdout}${result.stderr}`;
}

function readPng(file) {
    return PNG.sync.read(fs.readFileSync(file));
}

function pixelAt(png, x, y) {
    const offset = (y * png.width + x) * 4;

    return [png.data[offset], png.data[offset + 1], png.data[offset + 2], png.data[offset + 3]];
}

function isPaletteMember(pixel) {
    return palette.some(
        (colour) => colour[0] === pixel[0] && colour[1] === pixel[1] && colour[2] === pixel[2]
    );
}

beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'icon-from-face-test-'));
    palette = loadPalette();
});

afterEach(() => {
    fs.rmSync(tmpDir, {recursive: true, force: true});
});

describe('scripts/icon-from-face.js CLI', () => {
    it('writes an icon that is exactly 32×32', () => {
        const face = facePath('nope.png');
        const icon = iconPath('nope.png');
        solidFace(face, RED);

        const result = runScript([face, icon]);

        expect(result.status).toBe(0);
        const png = readPng(icon);
        expect(png.width).toBe(ICON_SIZE);
        expect(png.height).toBe(ICON_SIZE);
    });

    it('downsamples a solid 80×80 block into a solid 32×32 block', () => {
        const face = facePath('solid.png');
        const icon = iconPath('solid.png');
        solidFace(face, RED);

        const result = runScript([face, icon]);

        expect(result.status).toBe(0);
        const png = readPng(icon);

        for (let y = 0; y < ICON_SIZE; y += 1) {
            for (let x = 0; x < ICON_SIZE; x += 1) {
                expect(pixelAt(png, x, y)).toEqual([...RED, 255]);
            }
        }
    });

    it('turns opaque pixels at the block edge into the outline colour', () => {
        const face = facePath('block.png');
        const icon = iconPath('block.png');
        const pixels = Array.from({length: FACE_WIDTH * FACE_HEIGHT}, () => TRANSPARENT);

        for (let y = 10; y < 50; y += 1) {
            for (let x = 10; x < 50; x += 1) {
                pixels[y * FACE_WIDTH + x] = [...RED, 255];
            }
        }

        writePng(face, FACE_WIDTH, FACE_HEIGHT, pixels);

        const result = runScript([face, icon]);

        expect(result.status).toBe(0);
        const png = readPng(icon);
        const hasTransparentNeighbour = (x, y) => {
            const neighbours = [
                [x - 1, y],
                [x + 1, y],
                [x, y - 1],
                [x, y + 1]
            ];

            return neighbours.some(([nx, ny]) => {
                if (nx < 0 || ny < 0 || nx >= png.width || ny >= png.height) {
                    return false;
                }

                return pixelAt(png, nx, ny)[3] === 0;
            });
        };

        let outlineCount = 0;
        let redCount = 0;

        for (let y = 0; y < ICON_SIZE; y += 1) {
            for (let x = 0; x < ICON_SIZE; x += 1) {
                const pixel = pixelAt(png, x, y);
                if (pixel[3] === 0) {
                    continue;
                }

                if (hasTransparentNeighbour(x, y)) {
                    expect(pixel).toEqual([...OUTLINE, 255]);
                    outlineCount += 1;
                } else if (pixel.slice(0, 3).join(',') === RED.join(',')) {
                    redCount += 1;
                }
            }
        }

        expect(outlineCount).toBeGreaterThan(0);
        expect(redCount).toBeGreaterThan(0);
    });

    it('writes only palette colours or full transparency', () => {
        const face = facePath('nope.png');
        const icon = iconPath('nope.png');
        solidFace(face, [17, 34, 51]);

        const result = runScript([face, icon]);

        expect(result.status).toBe(0);
        const png = readPng(icon);

        for (let index = 0; index < png.width * png.height; index += 1) {
            const pixel = [
                png.data[index * 4],
                png.data[index * 4 + 1],
                png.data[index * 4 + 2],
                png.data[index * 4 + 3]
            ];

            expect([0, 255]).toContain(pixel[3]);
            if (pixel[3] === 255) {
                expect(isPaletteMember(pixel)).toBe(true);
            }
        }
    });

    it('fails a face that is not exactly 80×112', () => {
        const face = facePath('small.png');
        const icon = iconPath('small.png');
        writePng(
            face,
            40,
            40,
            Array.from({length: 40 * 40}, () => [...RED, 255])
        );

        const result = runScript([face, icon]);

        expect(result.status).not.toBe(0);
        expect(combinedOutput(result)).toMatch(/80×112/);
        expect(fs.existsSync(icon)).toBe(false);
    });

    it('overwrites an existing icon file', () => {
        const face = facePath('nope.png');
        const icon = iconPath('nope.png');
        solidFace(face, RED);
        fs.mkdirSync(path.dirname(icon), {recursive: true});
        fs.writeFileSync(icon, 'not a png');

        const result = runScript([face, icon]);

        expect(result.status).toBe(0);
        const png = readPng(icon);
        expect(png.width).toBe(ICON_SIZE);
        expect(png.height).toBe(ICON_SIZE);
    });

    it('reports the face, icon and colour count on success', () => {
        const face = facePath('nope.png');
        const icon = iconPath('nope.png');
        solidFace(face, RED);

        const result = runScript([face, icon]);

        expect(result.status).toBe(0);
        expect(result.stdout).toMatch(/icon draft:/);
        expect(result.stdout).toMatch(/→/);
        expect(result.stdout).toMatch(/1 colours/);
    });

    it('fails clearly when the input file is missing', () => {
        const result = runScript([facePath('missing.png'), iconPath('missing.png')]);

        expect(result.status).not.toBe(0);
        expect(combinedOutput(result)).toMatch(/icon-from-face:/);
    });

    it('prints usage and fails when called without arguments', () => {
        const result = runScript([]);

        expect(result.status).not.toBe(0);
        expect(combinedOutput(result)).toMatch(/usage/);
    });
});
