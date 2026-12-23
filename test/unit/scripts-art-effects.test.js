import {describe, it, expect} from 'vitest';
import {PixelCanvas} from '../../scripts/art/canvas.js';
import {
    FRAME_WIDTH,
    FRAME_HEIGHT,
    frameOffset,
    stripDimensions,
    isBlankCanvas,
    copyFrame
} from '../../scripts/art/effects/layout.js';
import EFFECTS from '../../scripts/art/effects/index.js';

describe('scripts/art/effects/layout.js', () => {
    it('places frames left to right at 80 px offsets', () => {
        expect(FRAME_WIDTH).toBe(80);
        expect(FRAME_HEIGHT).toBe(112);
        expect(frameOffset(0)).toBe(0);
        expect(frameOffset(1)).toBe(80);
        expect(frameOffset(11)).toBe(880);
    });

    it('rejects invalid frame indexes', () => {
        expect(() => frameOffset(-1)).toThrow(/frame index/);
        expect(() => frameOffset(1.5)).toThrow(/frame index/);
    });

    it('sizes a strip as frames x 80 by 112', () => {
        expect(stripDimensions(1)).toEqual({width: 80, height: 112});
        expect(stripDimensions(12)).toEqual({width: 960, height: 112});
        expect(() => stripDimensions(0)).toThrow(/frame count/);
    });

    it('detects fully transparent canvases', () => {
        const canvas = new PixelCanvas(80, 112);
        expect(isBlankCanvas(canvas)).toBe(true);
        canvas.px(4, 4, 8);
        expect(isBlankCanvas(canvas)).toBe(false);
    });

    it('copies a frame into its strip slot without touching other slots', () => {
        const strip = new PixelCanvas(160, 112);
        const frame = new PixelCanvas(80, 112);
        frame.px(0, 0, 8);
        frame.px(79, 111, 9);

        copyFrame(strip, frame, 1);

        expect(strip.get(80, 0)).toEqual({r: 0xa2, g: 0x26, b: 0x33, a: 255});
        expect(strip.get(159, 111).a).toBe(255);
        expect(strip.get(0, 0).a).toBe(0);
        expect(strip.get(79, 111).a).toBe(0);
    });

    it('rejects frames that do not fit the strip', () => {
        const strip = new PixelCanvas(160, 112);
        const frame = new PixelCanvas(80, 112);

        expect(() => copyFrame(strip, new PixelCanvas(10, 10), 0)).toThrow(/frame must be/);
        expect(() => copyFrame(strip, frame, 2)).toThrow(/does not fit/);
    });
});

describe('scripts/art/effects/index.js', () => {
    it('declares the five effects with frame counts and durations', () => {
        expect(Object.keys(EFFECTS).sort()).toEqual([
            'defuse',
            'draw',
            'explosion',
            'nope',
            'shuffle'
        ]);
        expect(EFFECTS.explosion).toMatchObject({frames: 12, duration: 900});
        expect(EFFECTS.defuse).toMatchObject({frames: 10, duration: 750});
        expect(EFFECTS.nope).toMatchObject({frames: 8, duration: 600});
        expect(EFFECTS.shuffle).toMatchObject({frames: 10, duration: 750});
        expect(EFFECTS.draw).toMatchObject({frames: 8, duration: 600});
    });

    it('exposes a draw function per effect', () => {
        Object.values(EFFECTS).forEach((effect) => {
            expect(typeof effect.draw).toBe('function');
        });
    });
});
