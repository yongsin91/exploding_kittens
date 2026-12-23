import {catHead, ellipse} from './common.js';

const HOOD_LIGHT = 23;
const HOOD = 24;
const HOOD_SHADE = 25;
const EAR_INNER = 25;
const SKIN_LIGHT = 31;
const SKIN = 32;
const EYE_WHITE = 20;
const PUPIL = 26;
const SCARF_LIGHT = 30;
const SCARF = 29;

/**
 * Draw the ninja cat: dark hood with a fur face opening and a pink scarf.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    catHead(canvas, {
        cy: 28,
        radius: 12,
        light: HOOD_LIGHT,
        base: HOOD,
        shade: HOOD_SHADE,
        inner: EAR_INNER
    });

    ellipse(canvas, 24, 30, 8, 6, SKIN);
    canvas.dither(18, 26, 28, 28, SKIN_LIGHT, SKIN);
    canvas.hline(18, 30, 34, HOOD);
    canvas.hline(20, 28, 35, HOOD_SHADE);

    canvas.filledRect(19, 29, 22, 30, EYE_WHITE);
    canvas.filledRect(26, 29, 29, 30, EYE_WHITE);
    canvas.px(21, 29, PUPIL);
    canvas.px(26, 29, PUPIL);
    canvas.px(24, 33, HOOD_SHADE);

    canvas.dither(12, 39, 36, 42, SCARF, SCARF_LIGHT);
    canvas.hline(12, 36, 43, SCARF);
    canvas.filledRect(33, 40, 38, 45, SCARF_LIGHT);
    canvas.line(35, 45, 31, 47, SCARF);
    canvas.line(38, 45, 40, 47, SCARF);
}

export default {draw};
