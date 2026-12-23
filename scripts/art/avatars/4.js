import {catHead, catFace, ellipse} from './common.js';

const FUR_LIGHT = 2;
const FUR = 1;
const FUR_SHADE = 5;
const EAR_INNER = 30;
const TOQUE = 20;
const TOQUE_SHADE = 21;

/**
 * Draw the chef cat: orange fur beneath a tall pleated white toque.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    catHead(canvas, {
        cy: 30,
        radius: 11,
        light: FUR_LIGHT,
        base: FUR,
        shade: FUR_SHADE,
        inner: EAR_INNER
    });
    catFace(canvas, {cy: 32, nose: 30});

    ellipse(canvas, 16, 8, 6, 6, TOQUE);
    ellipse(canvas, 24, 6, 7, 7, TOQUE);
    ellipse(canvas, 32, 8, 6, 6, TOQUE);
    canvas.dither(11, 10, 37, 14, TOQUE, TOQUE_SHADE);
    canvas.filledRect(13, 14, 35, 18, TOQUE);
    canvas.hline(13, 35, 19, TOQUE_SHADE);
    canvas.dither(14, 16, 34, 18, TOQUE, TOQUE_SHADE);
    canvas.vline(17, 6, 13, TOQUE_SHADE);
    canvas.vline(31, 6, 13, TOQUE_SHADE);
}

export default {draw};
