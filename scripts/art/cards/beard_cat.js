import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 22;
const PLATE_LIGHT = 23;
const FACE = 3;
const FACE_SHADE = 31;
const BEARD = 6;
const BEARD_LIGHT = 7;
const NOSE = 9;
const EYE = 20;

const CENTRE_X = 40;

function outlinedDisc(canvas, cx, cy, radius, fill) {
    canvas.disc(cx, cy, radius + 1, OUTLINE);
    canvas.disc(cx, cy, radius, fill);
}

function triangle(canvas, apexX, apexY, baseY, halfBase, fill) {
    for (let y = apexY; y <= baseY; y += 1) {
        const half = Math.round(((y - apexY) * halfBase) / (baseY - apexY));
        canvas.hline(apexX - half, apexX + half, y, fill);
    }

    canvas.line(apexX, apexY - 1, apexX - halfBase, baseY + 1, OUTLINE);
    canvas.line(apexX, apexY - 1, apexX + halfBase, baseY + 1, OUTLINE);
    canvas.hline(apexX - halfBase, apexX + halfBase, baseY + 1, OUTLINE);
}

function drawHead(canvas) {
    triangle(canvas, 28, 18, 32, 8, FACE);
    triangle(canvas, 52, 18, 32, 8, FACE);
    outlinedDisc(canvas, CENTRE_X, 38, 16, FACE);
    canvas.dither(28, 24, 42, 34, FACE_SHADE, FACE);
    canvas.dither(46, 44, 56, 54, FACE, FACE_SHADE);
    outlinedDisc(canvas, 33, 38, 3, OUTLINE);
    outlinedDisc(canvas, 47, 38, 3, OUTLINE);
    canvas.disc(33, 38, 2, EYE);
    canvas.disc(47, 38, 2, EYE);
    canvas.disc(34, 39, 1, OUTLINE);
    canvas.disc(48, 39, 1, OUTLINE);
    canvas.px(32, 37, FACE);
    canvas.px(46, 37, FACE);
    canvas.disc(CENTRE_X, 45, 2, NOSE);
    canvas.px(CENTRE_X, 47, NOSE);
    canvas.line(28, 43, 22, 42, OUTLINE);
    canvas.line(28, 45, 22, 47, OUTLINE);
    canvas.line(52, 43, 58, 42, OUTLINE);
    canvas.line(52, 45, 58, 47, OUTLINE);
}

function drawMoustache(canvas) {
    outlinedDisc(canvas, 33, 51, 7, BEARD);
    outlinedDisc(canvas, 47, 51, 7, BEARD);
    canvas.dither(29, 48, 38, 55, BEARD_LIGHT, BEARD);
    canvas.dither(42, 48, 51, 55, BEARD, BEARD_LIGHT);
    canvas.line(34, 55, 38, 53, OUTLINE);
    canvas.line(46, 55, 42, 53, OUTLINE);
}

function drawBeard(canvas) {
    outlinedDisc(canvas, CENTRE_X, 64, 15, BEARD);
    outlinedDisc(canvas, 28, 60, 10, BEARD_LIGHT);
    outlinedDisc(canvas, 52, 60, 10, BEARD);
    outlinedDisc(canvas, 33, 75, 9, BEARD_LIGHT);
    outlinedDisc(canvas, 47, 75, 9, BEARD);
    canvas.dither(24, 56, 38, 76, BEARD_LIGHT, BEARD);
    canvas.dither(42, 56, 56, 76, BEARD, BEARD_LIGHT);
    canvas.line(26, 52, 22, 48, BEARD_LIGHT);
    canvas.line(54, 52, 58, 48, BEARD);
}

/**
 * Draw the beard-cat motif: a cat head framed by a bushy beard and moustache.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 12, PLATE_LIGHT, PLATE);
    drawHead(canvas);
    drawMoustache(canvas);
    drawBeard(canvas);
}

export default {draw};
