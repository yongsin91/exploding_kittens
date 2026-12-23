import {describe, it, expect, beforeEach, afterEach} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {PNG} from 'pngjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = path.join(REPO_ROOT, 'scripts/check-art.js');

const RED = [190, 74, 47];
const OUTLINE = [24, 20, 37];

let tmpDir;

function writePng(file, width, height, pixels) {
    fs.mkdirSync(path.dirname(file), {recursive: true});
    const png = new PNG({width, height});

    for (let index = 0; index < width * height; index += 1) {
        const pixel = pixels[index] || [0, 0, 0, 0];
        png.data[index * 4] = pixel[0];
        png.data[index * 4 + 1] = pixel[1];
        png.data[index * 4 + 2] = pixel[2];
        png.data[index * 4 + 3] = pixel[3];
    }

    fs.writeFileSync(file, PNG.sync.write(png));
}

function cardPixels(width, height, overrides = {}) {
    const pixels = Array.from({length: width * height}, () => [...RED, 255]);

    Object.keys(overrides).forEach((index) => {
        pixels[Number(index)] = overrides[index];
    });

    pixels[0] = [...OUTLINE, 255];

    return pixels;
}

function compliantCard(file) {
    writePng(file, 80, 112, cardPixels(80, 112));
}

function runCheck(args) {
    return spawnSync(process.execPath, [SCRIPT, ...args], {encoding: 'utf8'});
}

function combinedOutput(result) {
    return `${result.stdout}${result.stderr}`;
}

function cardPath(name) {
    return path.join(tmpDir, 'assets/cards', name);
}

beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-art-test-'));
});

afterEach(() => {
    fs.rmSync(tmpDir, {recursive: true, force: true});
});

describe('scripts/check-art.js CLI', () => {
    it('passes a compliant card and reports its dimensions and colour count', () => {
        const file = cardPath('nope.png');
        compliantCard(file);

        const result = runCheck([file]);

        expect(result.status).toBe(0);
        expect(result.stdout).toMatch(/✓/);
        expect(result.stdout).toMatch(/80×112/);
        expect(result.stdout).toMatch(/2 colours/);
    });

    it('fails a card with the wrong dimensions', () => {
        const file = cardPath('nope.png');
        writePng(file, 40, 40, cardPixels(40, 40));

        const result = runCheck([file]);

        expect(result.status).not.toBe(0);
        expect(combinedOutput(result)).toMatch(/dimensions/);
        expect(combinedOutput(result)).toMatch(/80×112/);
    });

    it('fails an off-palette colour and names the offending hex value', () => {
        const file = cardPath('nope.png');
        const pixels = cardPixels(80, 112, {1: [0x12, 0x34, 0x56, 255]});
        writePng(file, 80, 112, pixels);

        const result = runCheck([file]);

        expect(result.status).not.toBe(0);
        expect(combinedOutput(result)).toMatch(/palette/);
        expect(combinedOutput(result)).toMatch(/#123456/);
    });

    it('fails a semi-transparent pixel', () => {
        const file = cardPath('nope.png');
        const pixels = cardPixels(80, 112, {1: [...RED, 128]});
        writePng(file, 80, 112, pixels);

        const result = runCheck([file]);

        expect(result.status).not.toBe(0);
        expect(combinedOutput(result)).toMatch(/semi-transparent/);
    });

    it('fails an image without the outline colour', () => {
        const file = cardPath('nope.png');
        writePng(
            file,
            80,
            112,
            Array.from({length: 80 * 112}, () => [...RED, 255])
        );

        const result = runCheck([file]);

        expect(result.status).not.toBe(0);
        expect(combinedOutput(result)).toMatch(/outline/i);
        expect(combinedOutput(result)).toMatch(/#181425/);
    });

    it('counts fully transparent pixels as a single colour', () => {
        const file = cardPath('nope.png');
        const pixels = Array.from({length: 80 * 112}, (_, index) => [index % 255, 7, 9, 0]);
        pixels[0] = [...OUTLINE, 255];
        pixels[1] = [...RED, 255];
        writePng(file, 80, 112, pixels);

        const result = runCheck([file]);

        expect(result.status).toBe(0);
        expect(result.stdout).toMatch(/3 colours/);
    });

    it('checks icons and table art against their own dimensions', () => {
        const icon = path.join(tmpDir, 'assets/icons/nope.png');
        const table = path.join(tmpDir, 'assets/table/felt.png');
        writePng(icon, 32, 32, cardPixels(32, 32));
        writePng(table, 64, 64, cardPixels(64, 64));

        const result = runCheck([icon, table]);

        expect(result.status).toBe(0);
        expect(result.stdout).toMatch(/32×32/);
        expect(result.stdout).toMatch(/64×64/);
    });

    it('exits non-zero when one of several files fails', () => {
        const good = cardPath('nope.png');
        const bad = cardPath('attack.png');
        compliantCard(good);
        writePng(bad, 10, 10, cardPixels(10, 10));

        const result = runCheck([good, bad]);

        expect(result.status).not.toBe(0);
        expect(result.stdout).toMatch(/✓/);
        expect(result.stdout).toMatch(/✗/);
    });

    it('warns about an unknown asset path but still checks PNG decoding', () => {
        const file = path.join(tmpDir, 'notes.png');
        writePng(file, 8, 8, cardPixels(8, 8));

        const result = runCheck([file]);

        expect(result.status).toBe(0);
        expect(result.stdout).toMatch(/unknown/i);
    });

    it('exits non-zero when a file does not exist', () => {
        const file = cardPath('missing.png');

        const result = runCheck([file]);

        expect(result.status).not.toBe(0);
        expect(combinedOutput(result)).toMatch(/missing\.png/);
    });

    it('exits non-zero when no file argument is given', () => {
        const result = runCheck([]);

        expect(result.status).not.toBe(0);
        expect(combinedOutput(result)).toMatch(/usage/i);
    });
});
