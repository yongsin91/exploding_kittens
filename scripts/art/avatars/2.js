import {catHead, catFace, triangle, ellipse} from './common.js';

const FUR_LIGHT = 21;
const FUR = 22;
const FUR_SHADE = 23;
const EAR_INNER = 30;
const HAT_LIGHT = 29;
const HAT = 28;
const STAR = 12;

/**
 * Draw the wizard cat: grey fur under a tall, slightly bent purple hat.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    catHead(canvas, {
        cy: 29,
        radius: 11,
        light: FUR_LIGHT,
        base: FUR,
        shade: FUR_SHADE,
        inner: EAR_INNER
    });
    catFace(canvas, {cy: 31});

    triangle(canvas, 27, 2, 19, 11, HAT);
    triangle(canvas, 26, 4, 17, 6, HAT_LIGHT);
    ellipse(canvas, 24, 19, 17, 3, HAT);
    canvas.hline(12, 36, 17, HAT_LIGHT);
    canvas.hline(10, 38, 21, HAT);

    canvas.px(30, 8, STAR);
    canvas.hline(29, 31, 9, STAR);
    canvas.px(30, 7, STAR);
    canvas.px(30, 10, STAR);
}

export default {draw};
