import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 16;
const PLATE_LIGHT = 15;
const RIND = 15;
const RIND_INNER = 14;
const FLESH = 9;
const FLESH_SHADE = 8;
const FUR = 23;
const FUR_SHADE = 24;
const GLINT = 20;
const CHEEK = 30;

const CENTRE_X = 40;
const APEX_Y = 14;
const BASE_Y = 72;

function outlinedDisc(canvas, cx, cy, radius, fill) {
    canvas.disc(cx, cy, radius + 1, OUTLINE);
    canvas.disc(cx, cy, radius, fill);
}

function triangle(canvas, apexY, baseY, halfBase, fill) {
    for (let y = apexY; y <= baseY; y += 1) {
        const half = Math.round(((y - apexY) * halfBase) / (baseY - apexY));
        canvas.hline(CENTRE_X - half, CENTRE_X + half, y, fill);
    }

    canvas.line(CENTRE_X, apexY - 1, CENTRE_X - halfBase, baseY + 1, OUTLINE);
    canvas.line(CENTRE_X, apexY - 1, CENTRE_X + halfBase, baseY + 1, OUTLINE);
    canvas.hline(CENTRE_X - halfBase, CENTRE_X + halfBase, baseY + 1, OUTLINE);
}

function drawWedge(canvas) {
    triangle(canvas, APEX_Y, BASE_Y, 28, RIND);
    canvas.dither(18, 58, 40, 68, RIND, RIND_INNER);
    triangle(canvas, APEX_Y + 5, BASE_Y - 3, 24, RIND_INNER);
    triangle(canvas, APEX_Y + 10, BASE_Y - 5, 19, FLESH);
    canvas.dither(22, 58, 58, 66, FLESH, FLESH_SHADE);
    canvas.line(16, 58, 26, 48, RIND_INNER);
    canvas.line(64, 58, 54, 48, RIND);
}

function drawSeeds(canvas) {
    const seeds = [
        [26, 52],
        [54, 50],
        [30, 62],
        [52, 62],
        [40, 66],
        [20, 62],
        [60, 60]
    ];

    seeds.forEach(([x, y]) => {
        canvas.px(x, y, OUTLINE);
        canvas.px(x + 1, y, OUTLINE);
        canvas.px(x, y + 1, OUTLINE);
    });
}

function drawFace(canvas) {
    canvas.line(28, 32, 24, 20, OUTLINE);
    canvas.line(30, 33, 28, 18, OUTLINE);
    canvas.line(28, 33, 26, 20, FUR);
    canvas.line(52, 32, 56, 20, OUTLINE);
    canvas.line(50, 33, 52, 18, OUTLINE);
    canvas.line(52, 33, 54, 20, FUR);
    outlinedDisc(canvas, CENTRE_X, 46, 13, FUR);
    canvas.dither(30, 36, 44, 44, FUR_SHADE, FUR);
    canvas.disc(34, 45, 3, GLINT);
    canvas.disc(46, 45, 3, GLINT);
    canvas.disc(35, 46, 2, OUTLINE);
    canvas.disc(47, 46, 2, OUTLINE);
    canvas.px(34, 44, FUR);
    canvas.px(46, 44, FUR);
    canvas.disc(CENTRE_X, 51, 2, CHEEK);
    canvas.line(37, 55, 40, 57, OUTLINE);
    canvas.line(40, 57, 43, 55, OUTLINE);
    canvas.line(27, 50, 20, 48, OUTLINE);
    canvas.line(27, 53, 20, 55, OUTLINE);
    canvas.line(53, 50, 60, 48, OUTLINE);
    canvas.line(53, 53, 60, 55, OUTLINE);
}

/**
 * Draw the cattermelon motif: a cat face sitting inside a watermelon wedge.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 12, PLATE_LIGHT, PLATE);
    drawWedge(canvas);
    drawSeeds(canvas);
    drawFace(canvas);
}

export default {draw};
