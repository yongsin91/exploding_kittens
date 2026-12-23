import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 22;
const PLATE_LIGHT = 23;
const PAW = 4;
const PAW_LIGHT = 31;
const PAW_MID = 32;
const HEART = 30;
const SPARK = 12;

function outlinedDisc(canvas, cx, cy, radius, fill) {
    canvas.disc(cx, cy, radius + 1, OUTLINE);
    canvas.disc(cx, cy, radius, fill);
}

function thickLine(canvas, x0, y0, x1, y1, colour, halfWidth) {
    for (let offset = -halfWidth; offset <= halfWidth; offset += 1) {
        canvas.line(x0 + offset, y0, x1 + offset, y1, colour);
    }
}

function drawArm(canvas) {
    thickLine(canvas, 9, 86, 38, 62, OUTLINE, 8);
    thickLine(canvas, 12, 84, 38, 63, PAW, 6);
    thickLine(canvas, 13, 82, 34, 64, PAW_MID, 2);
    canvas.dither(15, 72, 24, 82, PAW_LIGHT, PAW_MID);
}

function drawPaw(canvas) {
    outlinedDisc(canvas, 44, 57, 11, PAW);
    canvas.disc(41, 54, 5, PAW_LIGHT);
    canvas.dither(46, 60, 54, 66, PAW, PAW_MID);

    const toes = [
        [35, 43, 5],
        [44, 38, 5],
        [53, 40, 5],
        [60, 47, 4]
    ];

    toes.forEach(([x, y, radius]) => {
        outlinedDisc(canvas, x, y, radius, PAW);
        canvas.disc(x - 1, y - 1, radius - 2, PAW_LIGHT);
    });
}

function drawHeart(canvas) {
    outlinedDisc(canvas, 48, 24, 7, HEART);
    outlinedDisc(canvas, 58, 24, 7, HEART);
    for (let y = 0; y <= 16; y += 1) {
        const half = Math.round(13 - (y * 13) / 16);
        canvas.hline(53 - half, 53 + half, 30 + y, OUTLINE);
        canvas.hline(53 - half + 1, 53 + half - 1, 30 + y, HEART);
    }
    canvas.px(47, 21, PAW_LIGHT);
    canvas.line(48, 20, 49, 21, PAW_LIGHT);
}

function drawSpark(canvas, x, y, length) {
    canvas.hline(x - length, x + length, y, SPARK);
    canvas.vline(x, y - length, y + length, SPARK);
}

/**
 * Draw the favor motif: an outstretched paw offering a heart.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 12, PLATE_LIGHT, PLATE);
    drawArm(canvas);
    drawPaw(canvas);
    drawHeart(canvas);
    drawSpark(canvas, 18, 30, 3);
    drawSpark(canvas, 68, 62, 2);
}

export default {draw};
