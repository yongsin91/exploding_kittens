import {catHead, catFace} from './common.js';

const FUR_LIGHT = 3;
const FUR = 4;
const FUR_SHADE = 5;
const EAR_INNER = 30;
const BANDANA_LIGHT = 13;
const BANDANA = 14;
const BANDANA_SHADE = 15;

/**
 * Draw the explorer cat: tan fur and a green bandana tied over the brow.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    catHead(canvas, {
        light: FUR_LIGHT,
        base: FUR,
        shade: FUR_SHADE,
        inner: EAR_INNER
    });
    catFace(canvas, {cy: 30});

    canvas.dither(11, 16, 37, 20, BANDANA, BANDANA_LIGHT);
    canvas.hline(11, 37, 21, BANDANA_SHADE);
    canvas.hline(11, 37, 20, BANDANA);
    canvas.filledRect(34, 17, 40, 22, BANDANA);
    canvas.dither(35, 18, 39, 21, BANDANA_LIGHT, BANDANA);
    canvas.line(39, 21, 44, 27, BANDANA_SHADE);
    canvas.line(37, 22, 40, 29, BANDANA_SHADE);
    canvas.px(40, 28, BANDANA);
    canvas.px(43, 26, BANDANA);
}

export default {draw};
