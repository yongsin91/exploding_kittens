import {triangle, bandedDisc} from './common.js';

const STEEL_LIGHT = 21;
const STEEL = 22;
const STEEL_SHADE = 23;
const BLUE = 18;
const BLUE_DEEP = 17;
const GLINT = 20;
const OUTLINE = 26;

/**
 * Draw the robot cat: boxy steel head, antenna, riveted ears and blue visor eyes.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    triangle(canvas, 13, 8, 18, 4, STEEL_SHADE);
    triangle(canvas, 35, 8, 18, 4, STEEL_SHADE);
    canvas.vline(24, 8, 14, STEEL_SHADE);
    canvas.disc(24, 6, 2, BLUE);

    canvas.filledRect(10, 17, 38, 39, STEEL);
    canvas.dither(11, 18, 23, 27, STEEL_LIGHT, STEEL);
    canvas.dither(24, 31, 37, 38, STEEL, STEEL_SHADE);
    canvas.filledRect(6, 22, 10, 31, STEEL_SHADE);
    canvas.filledRect(38, 22, 42, 31, STEEL_SHADE);

    canvas.filledRect(14, 23, 21, 27, BLUE_DEEP);
    canvas.filledRect(27, 23, 34, 27, BLUE_DEEP);
    canvas.filledRect(15, 24, 20, 26, BLUE);
    canvas.filledRect(28, 24, 33, 26, BLUE);
    canvas.px(15, 24, GLINT);
    canvas.px(28, 24, GLINT);

    canvas.hline(16, 32, 33, OUTLINE);
    canvas.vline(20, 32, 35, OUTLINE);
    canvas.vline(28, 32, 35, OUTLINE);
    canvas.px(24, 20, BLUE_DEEP);
    canvas.px(18, 35, BLUE);
    canvas.px(30, 35, BLUE);
    bandedDisc(canvas, 24, 39, 2, STEEL_LIGHT, STEEL, STEEL_SHADE);
}

export default {draw};
