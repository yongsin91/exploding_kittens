import {describe, it, expect} from 'vitest';
import {PixelCanvas} from '../../scripts/art/canvas.js';
import {P} from '../../scripts/art/palette.js';
import {
    triangle,
    ellipse,
    bandedDisc,
    catHead,
    trapezoid
} from '../../scripts/art/avatars/common.js';
import AVATARS, {AVATAR_SIZE} from '../../scripts/art/avatars/index.js';
import {composeAvatar} from '../../scripts/generate-art.js';

function toHex(red, green, blue) {
    const channel = (value) => value.toString(16).padStart(2, '0');

    return `#${channel(red)}${channel(green)}${channel(blue)}`;
}

const PALETTE_HEX = new Set(P.map((colour) => toHex(colour.r, colour.g, colour.b)));

function opaqueCount(canvas) {
    let count = 0;

    for (let i = 3; i < canvas.data.length; i += 4) {
        if (canvas.data[i] !== 0) {
            count += 1;
        }
    }

    return count;
}

describe('scripts/art/avatars/common.js', () => {
    it('draws a triangle that narrows toward its apex', () => {
        const canvas = new PixelCanvas(16, 16);
        triangle(canvas, 8, 2, 10, 6, 9);

        expect(canvas.get(8, 2).a).toBe(255);
        expect(canvas.get(8, 10).a).toBe(255);
        expect(canvas.get(2, 10).a).toBe(255);
        expect(canvas.get(14, 10).a).toBe(255);
        expect(canvas.get(2, 2).a).toBe(0);
    });

    it('draws an ellipse with the requested radii', () => {
        const canvas = new PixelCanvas(24, 24);
        ellipse(canvas, 12, 12, 6, 3, 10);

        expect(canvas.get(6, 12).a).toBe(255);
        expect(canvas.get(18, 12).a).toBe(255);
        expect(canvas.get(12, 9).a).toBe(255);
        expect(canvas.get(12, 15).a).toBe(255);
        expect(canvas.get(12, 8).a).toBe(0);
    });

    it('draws a trapezoid that widens toward the base', () => {
        const canvas = new PixelCanvas(24, 24);
        trapezoid(canvas, 4, 12, 3, 8, 12, 21);

        expect(canvas.get(12, 4).a).toBe(255);
        expect(canvas.get(4, 12).a).toBe(255);
        expect(canvas.get(20, 12).a).toBe(255);
        expect(canvas.get(4, 4).a).toBe(0);
    });

    it('fills a banded disc only inside its radius', () => {
        const canvas = new PixelCanvas(24, 24);
        bandedDisc(canvas, 12, 12, 8, 13, 14, 15);

        expect(canvas.get(12, 12).a).toBe(255);
        expect(canvas.get(4, 12).a).toBe(255);
        expect(canvas.get(20, 12).a).toBe(255);
        expect(canvas.get(12, 3).a).toBe(0);
        expect(canvas.get(1, 1).a).toBe(0);
    });

    it('lightens the top-left of a banded disc and darkens the lower-right', () => {
        const canvas = new PixelCanvas(24, 24);
        bandedDisc(canvas, 12, 12, 8, 13, 14, 15);

        expect(canvas.get(8, 8)).toEqual({...P[12], a: 255});
        expect(canvas.get(16, 16)).toEqual({...P[14], a: 255});
    });

    it('draws a cat head with ears above the face disc', () => {
        const canvas = new PixelCanvas(AVATAR_SIZE, AVATAR_SIZE);
        catHead(canvas, {light: 3, base: 4, shade: 5, inner: 30});

        expect(canvas.get(24, 28).a).toBe(255);
        expect(canvas.get(16, 12).a).toBe(255);
        expect(canvas.get(32, 12).a).toBe(255);
        expect(canvas.get(24, 5).a).toBe(0);
        expect(opaqueCount(canvas)).toBeGreaterThan(300);
    });
});

describe('scripts/art/avatars/index.js', () => {
    it('exposes six ordered avatar drawers at 48 px', () => {
        expect(AVATAR_SIZE).toBe(48);
        expect(AVATARS).toHaveLength(6);
        expect(Object.isFrozen(AVATARS)).toBe(true);

        AVATARS.forEach((avatar, index) => {
            expect(avatar.index).toBe(index + 1);
            expect(typeof avatar.draw).toBe('function');
            expect(Object.isFrozen(avatar)).toBe(true);
        });
    });

    it('rejects an unknown avatar index', () => {
        expect(() => composeAvatar(0)).toThrow(/unknown avatar/);
        expect(() => composeAvatar(7)).toThrow(/unknown avatar/);
    });

    it('composes six palette-clean 48x48 avatars with hard alpha and an outline', () => {
        AVATARS.forEach(({index}) => {
            const canvas = composeAvatar(index);
            let outlineSeen = false;

            expect({width: canvas.width, height: canvas.height}, `avatar ${index}`).toEqual({
                width: AVATAR_SIZE,
                height: AVATAR_SIZE
            });
            expect(opaqueCount(canvas), `avatar ${index}`).toBeGreaterThan(200);

            for (let i = 0; i < canvas.data.length; i += 4) {
                const alpha = canvas.data[i + 3];
                expect([0, 255], `avatar ${index} alpha`).toContain(alpha);
                if (alpha === 0) {
                    continue;
                }
                const hex = toHex(canvas.data[i], canvas.data[i + 1], canvas.data[i + 2]);
                expect(PALETTE_HEX.has(hex), `avatar ${index} ${hex}`).toBe(true);
                if (hex === '#181425') {
                    outlineSeen = true;
                }
            }

            expect(outlineSeen, `avatar ${index} outline`).toBe(true);
        });
    });

    it('gives every avatar a distinct silhouette', () => {
        const signatures = AVATARS.map(({index}) => composeAvatar(index).data.toString('hex'));

        expect(new Set(signatures).size).toBe(6);
    });
});
