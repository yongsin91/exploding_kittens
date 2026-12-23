import {describe, it, expect} from 'vitest';
import {PNG} from 'pngjs';
import {downsampleFace} from '../../scripts/icon-from-face.js';
import {P, colour} from '../../scripts/art/palette.js';

const FACE_WIDTH = 80;
const FACE_HEIGHT = 112;
const ICON_SIZE = 32;
const OUTLINE = colour(26);

function fullBleedFace(background, block) {
    const png = new PNG({width: FACE_WIDTH, height: FACE_HEIGHT});

    for (let y = 0; y < FACE_HEIGHT; y += 1) {
        for (let x = 0; x < FACE_WIDTH; x += 1) {
            const inside = x >= 16 && x < 64 && y >= 12 && y < 60;
            const fill = inside ? block : background;
            const offset = (y * FACE_WIDTH + x) * 4;

            png.data[offset] = fill.r;
            png.data[offset + 1] = fill.g;
            png.data[offset + 2] = fill.b;
            png.data[offset + 3] = 255;
        }
    }

    return png;
}

function hasOutline(png) {
    for (let offset = 0; offset < png.data.length; offset += 4) {
        if (
            png.data[offset] === OUTLINE.r &&
            png.data[offset + 1] === OUTLINE.g &&
            png.data[offset + 2] === OUTLINE.b
        ) {
            return true;
        }
    }

    return false;
}

describe('icon-from-face full-bleed outline fallback', () => {
    it('adds a 1-px icon outline when an opaque multi-colour crop averages it away', () => {
        const face = fullBleedFace(colour(1), colour(9));
        const icon = downsampleFace(face, P);

        expect(icon.width).toBe(ICON_SIZE);
        expect(icon.height).toBe(ICON_SIZE);
        expect(hasOutline(icon)).toBe(true);
    });

    it('leaves a single-colour crop unchanged', () => {
        const face = fullBleedFace(colour(1), colour(1));
        const icon = downsampleFace(face, P);
        const expected = colour(1);

        for (let offset = 0; offset < icon.data.length; offset += 4) {
            expect([icon.data[offset], icon.data[offset + 1], icon.data[offset + 2]]).toEqual([
                expected.r,
                expected.g,
                expected.b
            ]);
        }
    });
});
