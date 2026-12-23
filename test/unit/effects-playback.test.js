import {describe, it, expect} from 'vitest';
import ASSETS from '../../js/modules/00-assets.js';
import {effectScale, effectStyle} from '../../js/modules/10-ui-renderer.js';

const EFFECT_NAMES = ['explosion', 'defuse', 'nope', 'shuffle', 'draw'];

describe('Module 10 — Effect playback', () => {
    describe('effectStyle', () => {
        it('returns null for an unknown effect', () => {
            expect(effectStyle('fireworks')).toBeNull();
            expect(effectStyle('')).toBeNull();
            expect(effectStyle(undefined)).toBeNull();
        });

        it('builds the effect class from the manifest name', () => {
            EFFECT_NAMES.forEach((name) => {
                const style = effectStyle(name, 1);

                expect(style.className).toBe(`effect effect--${name}`);
            });
        });

        it('reads the sheet source from the manifest', () => {
            EFFECT_NAMES.forEach((name) => {
                const style = effectStyle(name, 1);

                expect(style.style['background-image']).toBe(`url(${ASSETS.effects[name].src})`);
            });
        });

        it('sizes the frame from the manifest frameWidth', () => {
            EFFECT_NAMES.forEach((name) => {
                const effect = ASSETS.effects[name];
                const style = effectStyle(name, 2);

                expect(style.style['--effect-frame-w']).toBe(`${effect.frameWidth * 2}px`);
                expect(style.style['--effect-w']).toBe(`${effect.frameWidth * 2}px`);
                expect(style.style['--effect-h']).toBe(`${effect.frameHeight * 2}px`);
                expect(style.style['--effect-scale']).toBe('2');
            });
        });

        it('steps the animation once per sheet frame', () => {
            EFFECT_NAMES.forEach((name) => {
                const effect = ASSETS.effects[name];
                const style = effectStyle(name, 1);

                expect(style.style['animation-name']).toBe(`effect-play-${effect.frames}`);
                expect(style.style['animation-timing-function']).toBe(`steps(${effect.frames})`);
                expect(style.style['background-size']).toBe(
                    `${effect.frames * effect.frameWidth}px ${effect.frameHeight}px`
                );
            });
        });

        it('takes the animation duration from the manifest', () => {
            EFFECT_NAMES.forEach((name) => {
                const effect = ASSETS.effects[name];
                const style = effectStyle(name, 1);

                expect(style.style['animation-duration']).toBe(`${effect.duration}ms`);
                expect(style.style['animation-iteration-count']).toBe('1');
                expect(style.style['animation-fill-mode']).toBe('forwards');
            });
        });

        it('clamps the scale to a positive integer', () => {
            const effect = ASSETS.effects.explosion;

            expect(effectStyle('explosion', 0).style['--effect-w']).toBe(`${effect.frameWidth}px`);
            expect(effectStyle('explosion', 2.9).style['--effect-w']).toBe(
                `${effect.frameWidth * 2}px`
            );
            expect(effectStyle('explosion', -4).style['--effect-scale']).toBe('1');
            expect(effectStyle('explosion').style['--effect-scale']).toBe('1');
        });
    });

    describe('effectScale', () => {
        it('fits whole frames into the available space', () => {
            expect(effectScale(80)).toBe(1);
            expect(effectScale(159)).toBe(1);
            expect(effectScale(160)).toBe(2);
            expect(effectScale(400, 80)).toBe(5);
        });

        it('never returns less than one', () => {
            expect(effectScale(0)).toBe(1);
            expect(effectScale(-120)).toBe(1);
            expect(effectScale(Number.NaN)).toBe(1);
        });
    });
});
