import {describe, it, expect, beforeEach, afterEach} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {PNG} from 'pngjs';
import {parsePalette, nearestColour} from '../../scripts/quantise.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = path.join(REPO_ROOT, 'scripts/quantise.js');
const PALETTE_FILE = path.join(REPO_ROOT, 'assets/palette/endesga32.hex');

const RED = [190, 74, 47];
const CRIMSON = [162, 38, 51];
const TIE = [176, 56, 49];

let tmpDir;

function writePng(file, width, height, pixels) {
    const png = new PNG({width, height});

    pixels.forEach((pixel, index) => {
        png.data[index * 4] = pixel[0];
        png.data[index * 4 + 1] = pixel[1];
        png.data[index * 4 + 2] = pixel[2];
        png.data[index * 4 + 3] = pixel[3];
    });

    fs.writeFileSync(file, PNG.sync.write(png));
}

function readPng(file) {
    return PNG.sync.read(fs.readFileSync(file));
}

function pixelAt(png, index) {
    return Array.from(png.data.subarray(index * 4, index * 4 + 4));
}

function runQuantise(args) {
    return spawnSync(process.execPath, [SCRIPT, ...args], {encoding: 'utf8'});
}

beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quantise-test-'));
});

afterEach(() => {
    fs.rmSync(tmpDir, {recursive: true, force: true});
});

describe('parsePalette', () => {
    it('parses the 32 entries of the Endesga 32 palette', () => {
        const palette = parsePalette(fs.readFileSync(PALETTE_FILE, 'utf8'));

        expect(palette).toHaveLength(32);
        expect(palette[0]).toEqual({r: 190, g: 74, b: 47});
        expect(palette[31]).toEqual({r: 194, g: 133, b: 105});
    });

    it('rejects a palette without exactly 32 entries', () => {
        const short = fs.readFileSync(PALETTE_FILE, 'utf8').split('\n').slice(0, 31).join('\n');

        expect(() => parsePalette(short)).toThrow(/32/);
        expect(() => parsePalette('')).toThrow(/32/);
    });

    it('rejects entries that are not lowercase #rrggbb hex colours', () => {
        const lines = fs.readFileSync(PALETTE_FILE, 'utf8').trim().split('\n');
        lines[5] = '#GGGGGG';

        expect(() => parsePalette(lines.join('\n'))).toThrow(/hex/i);
    });
});

describe('nearestColour', () => {
    const palette = parsePalette(fs.readFileSync(PALETTE_FILE, 'utf8'));

    it('snaps an exact palette colour to itself', () => {
        expect(nearestColour({r: RED[0], g: RED[1], b: RED[2]}, palette)).toEqual({
            r: RED[0],
            g: RED[1],
            b: RED[2]
        });
    });

    it('breaks ties in favour of the lower palette index', () => {
        expect(nearestColour({r: TIE[0], g: TIE[1], b: TIE[2]}, palette)).toEqual({
            r: RED[0],
            g: RED[1],
            b: RED[2]
        });
        expect(nearestColour({r: TIE[0], g: TIE[1], b: TIE[2]}, palette)).not.toEqual({
            r: CRIMSON[0],
            g: CRIMSON[1],
            b: CRIMSON[2]
        });
    });
});

describe('scripts/quantise.js CLI', () => {
    it('leaves pixels that already match a palette colour unchanged', () => {
        const input = path.join(tmpDir, 'exact.png');
        const output = path.join(tmpDir, 'exact-out.png');
        const pixels = Array.from({length: 16}, () => [...RED, 255]);
        writePng(input, 4, 4, pixels);

        const result = runQuantise([input, output]);

        expect(result.status).toBe(0);
        expect(result.stdout).toMatch(/0 px changed/);
        const png = readPng(output);
        expect(pixelAt(png, 0)).toEqual([...RED, 255]);
    });

    it('snaps off-palette colours to the nearest palette entry', () => {
        const input = path.join(tmpDir, 'near.png');
        const output = path.join(tmpDir, 'near-out.png');
        writePng(
            input,
            2,
            2,
            Array.from({length: 4}, () => [190, 80, 48, 255])
        );

        const result = runQuantise([input, output]);

        expect(result.status).toBe(0);
        expect(readPng(output).data.subarray(0, 4)).toEqual(Buffer.from([...RED, 255]));
    });

    it('snaps equidistant colours to the lower palette index', () => {
        const input = path.join(tmpDir, 'tie.png');
        const output = path.join(tmpDir, 'tie-out.png');
        writePng(input, 4, 4, [[...TIE, 255]]);

        const result = runQuantise([input, output]);

        expect(result.status).toBe(0);
        expect(pixelAt(readPng(output), 0)).toEqual([...RED, 255]);
    });

    it('flattens semi-transparent pixels to hard edges', () => {
        const input = path.join(tmpDir, 'alpha.png');
        const output = path.join(tmpDir, 'alpha-out.png');
        writePng(input, 4, 4, [
            [190, 80, 48, 100],
            [190, 80, 48, 200],
            [190, 80, 48, 127],
            [190, 80, 48, 128]
        ]);

        const result = runQuantise([input, output]);

        expect(result.status).toBe(0);
        const png = readPng(output);
        expect(pixelAt(png, 0)).toEqual([0, 0, 0, 0]);
        expect(pixelAt(png, 1)).toEqual([...RED, 255]);
        expect(pixelAt(png, 2)).toEqual([0, 0, 0, 0]);
        expect(pixelAt(png, 3)).toEqual([...RED, 255]);
    });

    it('preserves the input dimensions', () => {
        const input = path.join(tmpDir, 'dims.png');
        const output = path.join(tmpDir, 'dims-out.png');
        writePng(
            input,
            3,
            5,
            Array.from({length: 15}, () => [...RED, 255])
        );

        const result = runQuantise([input, output]);

        expect(result.status).toBe(0);
        const png = readPng(output);
        expect({width: png.width, height: png.height}).toEqual({width: 3, height: 5});
    });

    it('overwrites the input in place when no output path is given', () => {
        const input = path.join(tmpDir, 'in-place.png');
        writePng(
            input,
            2,
            2,
            Array.from({length: 4}, () => [190, 80, 48, 100])
        );
        const before = fs.readFileSync(input);

        const result = runQuantise([input]);

        expect(result.status).toBe(0);
        expect(result.stdout).toMatch(/in-place\.png/);
        expect(fs.readFileSync(input)).not.toEqual(before);
        const png = readPng(input);
        expect({width: png.width, height: png.height}).toEqual({width: 2, height: 2});
        expect(pixelAt(png, 0)).toEqual([0, 0, 0, 0]);
    });

    it('only writes palette colours plus transparency to the output', () => {
        const input = path.join(tmpDir, 'mixed.png');
        const output = path.join(tmpDir, 'mixed-out.png');
        const palette = parsePalette(fs.readFileSync(PALETTE_FILE, 'utf8'));
        const allowed = new Set(palette.map((colour) => `${colour.r},${colour.g},${colour.b}`));
        writePng(
            input,
            4,
            4,
            Array.from({length: 16}, (_, index) => [index * 13, index * 7, 255 - index * 11, 255])
        );

        const result = runQuantise([input, output]);

        expect(result.status).toBe(0);
        const png = readPng(output);
        for (let i = 0; i < png.data.length; i += 4) {
            const alpha = png.data[i + 3];
            expect([0, 255]).toContain(alpha);
            if (alpha === 255) {
                expect(allowed.has(`${png.data[i]},${png.data[i + 1]},${png.data[i + 2]}`)).toBe(
                    true
                );
            }
        }
    });

    it('exits non-zero with a clear message when the input file is missing', () => {
        const result = runQuantise([path.join(tmpDir, 'missing.png')]);

        expect(result.status).not.toBe(0);
        expect(result.stderr).toMatch(/missing\.png/);
    });
});
