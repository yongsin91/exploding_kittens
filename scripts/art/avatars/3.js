import {catHead, catFace, ellipse, trapezoid} from './common.js';

const FUR_LIGHT = 31;
const FUR = 32;
const FUR_SHADE = 4;
const EAR_INNER = 30;
const HAT_LIGHT = 21;
const HAT_BRIM = 22;
const HAT = 23;
const HAT_BAND = 24;
const MONOCLE = 21;

/**
 * Draw the detective cat: grey fedora, tan fur and a monocle over one eye.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    catHead(canvas, {
        cy: 31,
        radius: 11,
        light: FUR_LIGHT,
        base: FUR,
        shade: FUR_SHADE,
        inner: EAR_INNER
    });
    catFace(canvas, {cy: 33, nose: 5});

    trapezoid(canvas, 5, 15, 8, 10, 24, HAT);
    canvas.dither(15, 7, 22, 14, HAT_LIGHT, HAT);
    canvas.hline(14, 34, 13, HAT_BAND);
    canvas.hline(14, 34, 14, HAT_BAND);
    ellipse(canvas, 24, 16, 19, 3, HAT_BRIM);
    canvas.hline(7, 41, 18, HAT);
    canvas.hline(7, 41, 17, HAT_BAND);

    canvas.circle(29, 33, 3, MONOCLE);
    canvas.line(32, 35, 38, 42, MONOCLE);
    canvas.px(38, 42, MONOCLE);
}

export default {draw};
