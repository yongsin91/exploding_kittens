import {describe, it, expect, beforeEach, afterEach} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {PNG} from 'pngjs';
import {P, OUTLINE, loadPalette} from '../../scripts/art/palette.js';
import {PixelCanvas} from '../../scripts/art/canvas.js';
import {drawFrame} from '../../scripts/art/frame.js';
import {draw as drawBack} from '../../scripts/art/cards/back.js';
import {composeCard} from '../../scripts/generate-art.js';
import {checkPng} from '../../scripts/check-art.js';
import {quantiseCanvas} from '../../scripts/art/verify.js';

const RED = {r: 0xa2, g: 0x26, b: 0x33};
let tmpDir;

beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'art-core-test-'));
});

afterEach(() => {
    fs.rmSync(tmpDir, {recursive: true, force: true});
});

function pixel(canvas, x, y) {
    return canvas.get(x, y);
}

describe('scripts/art/palette.js', () => {
    it('exposes all 32 palette entries in file order', () => {
        expect(P).toHaveLength(32);
        expect(P[0]).toEqual({r: 0xbe, g: 0x4a, b: 0x2f});
        expect(P[7]).toEqual(RED);
    });

    it('exposes the outline accessor as style-guide index 26', () => {
        expect(OUTLINE).toEqual({r: 0x18, g: 0x14, b: 0x25});
        expect(OUTLINE).toBe(P[25]);
    });

    it('fails loudly on a malformed palette file', () => {
        const file = path.join(tmpDir, 'broken.hex');
        fs.writeFileSync(file, '#be4a2f\nnot-a-colour\n');

        expect(() => loadPalette(file)).toThrow(/palette/i);
    });
});

describe('scripts/art/canvas.js primitives', () => {
    it('sets a single pixel with hard alpha', () => {
        const canvas = new PixelCanvas(4, 4);
        canvas.px(1, 2, 8);

        expect(pixel(canvas, 1, 2)).toEqual({...RED, a: 255});
        expect(pixel(canvas, 0, 0)).toEqual({r: 0, g: 0, b: 0, a: 0});
    });

    it('accepts an RGB object as well as an index', () => {
        const canvas = new PixelCanvas(2, 2);
        canvas.px(0, 0, {r: 1, g: 2, b: 3});

        expect(pixel(canvas, 0, 0)).toEqual({r: 1, g: 2, b: 3, a: 255});
    });

    it('clips out-of-bounds writes and zeroes fully transparent pixels', () => {
        const canvas = new PixelCanvas(2, 2);
        canvas.px(10, 10, 8);
        canvas.px(0, 0, 8, 0);

        expect(pixel(canvas, 0, 0)).toEqual({r: 0, g: 0, b: 0, a: 0});
        expect(canvas.data).toHaveLength(16);
    });

    it('draws a filled rectangle including both corners', () => {
        const canvas = new PixelCanvas(6, 6);
        canvas.filledRect(1, 1, 4, 3, 8);

        expect(pixel(canvas, 1, 1).a).toBe(255);
        expect(pixel(canvas, 4, 3).a).toBe(255);
        expect(pixel(canvas, 3, 2).a).toBe(255);
        expect(pixel(canvas, 0, 0).a).toBe(0);
        expect(pixel(canvas, 5, 5).a).toBe(0);
    });

    it('draws an unfilled rectangle with an empty interior', () => {
        const canvas = new PixelCanvas(6, 6);
        canvas.rect(1, 1, 4, 4, 8);

        expect(pixel(canvas, 1, 1).a).toBe(255);
        expect(pixel(canvas, 4, 4).a).toBe(255);
        expect(pixel(canvas, 2, 2).a).toBe(0);
    });

    it('draws horizontal and vertical lines', () => {
        const canvas = new PixelCanvas(5, 5);
        canvas.hline(1, 3, 2, 8);
        canvas.vline(4, 0, 2, 9);

        expect(pixel(canvas, 1, 2).a).toBe(255);
        expect(pixel(canvas, 3, 2).a).toBe(255);
        expect(pixel(canvas, 0, 2).a).toBe(0);
        expect(pixel(canvas, 4, 0).a).toBe(255);
        expect(pixel(canvas, 4, 2).a).toBe(255);
        expect(pixel(canvas, 4, 3).a).toBe(0);
    });

    it('draws a diagonal line with Bresenham endpoints', () => {
        const canvas = new PixelCanvas(5, 5);
        canvas.line(0, 0, 4, 4, 8);

        for (let i = 0; i < 5; i += 1) {
            expect(pixel(canvas, i, i).a).toBe(255);
        }
        expect(pixel(canvas, 1, 0).a).toBe(0);
    });

    it('draws a filled disc and a one-pixel circle outline', () => {
        const canvas = new PixelCanvas(11, 11);
        canvas.disc(5, 5, 3, 8);
        expect(pixel(canvas, 5, 5).a).toBe(255);
        expect(pixel(canvas, 5, 2).a).toBe(255);
        expect(pixel(canvas, 5, 0).a).toBe(0);

        const ring = new PixelCanvas(11, 11);
        ring.circle(5, 5, 3, 8);
        expect(pixel(ring, 5, 2).a).toBe(255);
        expect(pixel(ring, 5, 5).a).toBe(0);
    });

    it('dithers a 50 % checkerboard between two colours', () => {
        const canvas = new PixelCanvas(4, 4);
        canvas.dither(0, 0, 3, 3, 8, 9);

        expect(pixel(canvas, 0, 0)).toEqual({...RED, a: 255});
        expect(pixel(canvas, 1, 0)).toEqual({r: 0xe4, g: 0x3b, b: 0x44, a: 255});
        expect(pixel(canvas, 1, 1)).toEqual({...RED, a: 255});
    });

    it('outlines opaque pixels that touch transparency', () => {
        const canvas = new PixelCanvas(6, 6);
        canvas.filledRect(2, 2, 3, 3, 8);
        canvas.outline(26);

        expect(pixel(canvas, 2, 2)).toEqual({...OUTLINE, a: 255});
        expect(pixel(canvas, 3, 3)).toEqual({...OUTLINE, a: 255});
    });

    it('encodes a PNG with hard alpha only', () => {
        const canvas = new PixelCanvas(3, 2);
        canvas.px(0, 0, 8);
        canvas.px(1, 0, 8, 12);

        const png = canvas.toPNG();
        const decoded = PNG.sync.read(PNG.sync.write(png));

        expect(decoded.width).toBe(3);
        expect(decoded.height).toBe(2);
        for (let i = 3; i < decoded.data.length; i += 4) {
            expect([0, 255]).toContain(decoded.data[i]);
        }
    });
});

describe('scripts/art/frame.js', () => {
    it('draws a 1-px outline around the full card', () => {
        const canvas = new PixelCanvas(80, 112);
        drawFrame(canvas);

        expect(pixel(canvas, 0, 0)).toEqual({...OUTLINE, a: 255});
        expect(pixel(canvas, 79, 111)).toEqual({...OUTLINE, a: 255});
        expect(pixel(canvas, 40, 0)).toEqual({...OUTLINE, a: 255});
    });

    it('draws a 2-px inner accent border and leaves the art window empty', () => {
        const canvas = new PixelCanvas(80, 112);
        drawFrame(canvas);

        expect(pixel(canvas, 1, 1).a).toBe(255);
        expect(pixel(canvas, 2, 1).a).toBe(255);
        expect(pixel(canvas, 40, 50).a).toBe(0);
        expect(pixel(canvas, 3, 3).a).toBe(0);
    });
});

describe('scripts/art/cards/back.js', () => {
    it('fills the art window and draws the paw motif inside the frame', () => {
        const canvas = new PixelCanvas(80, 112);
        drawFrame(canvas);
        drawBack(canvas);

        expect(pixel(canvas, 40, 70).a).toBe(255);
        expect(pixel(canvas, 40, 8).a).toBe(255);
        expect(pixel(canvas, 0, 0)).toEqual({...OUTLINE, a: 255});
    });
});

describe('scripts/generate-art.js composition', () => {
    it('produces a card back buffer that passes every check-art rule', () => {
        const canvas = composeCard('back');
        const png = canvas.toPNG();
        const result = checkPng(png, P, {width: 80, height: 112});

        expect(result.failures).toEqual([]);
        expect(png.width).toBe(80);
        expect(png.height).toBe(112);
    });

    it('quantises off-palette colours to the nearest index with ties to the lower one', () => {
        const canvas = new PixelCanvas(2, 1);
        canvas.px(0, 0, {r: 0xbe, g: 0x4a, b: 0x30});
        canvas.px(1, 0, {r: 0xbe, g: 0x4a, b: 0x2e});
        quantiseCanvas(canvas);

        expect(pixel(canvas, 0, 0)).toEqual({...P[0], a: 255});
        expect(pixel(canvas, 1, 0)).toEqual({...P[0], a: 255});
    });
});
