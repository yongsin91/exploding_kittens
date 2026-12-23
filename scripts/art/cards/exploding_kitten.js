import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 8;
const BURST_MAIN = 11;
const BURST_HOT = 12;
const BOMB = 25;
const BOMB_HIGHLIGHT = 22;
const FUR = 24;
const FUR_LIGHT = 23;
const FUSE = 4;
const SPARK = 9;
const SPARK_CORE = 8;

const CENTRE_X = 40;
const CENTRE_Y = 52;

function outlinedDisc(canvas, cx, cy, radius, fill) {
    canvas.disc(cx, cy, radius + 1, OUTLINE);
    canvas.disc(cx, cy, radius, fill);
}

function starburst(canvas) {
    const rays = 12;

    for (let i = 0; i < rays; i += 1) {
        const angle = (Math.PI * 2 * i) / rays;
        const x = Math.round(CENTRE_X + Math.cos(angle) * 45);
        const y = Math.round(CENTRE_Y + Math.sin(angle) * 45);
        const colour = i % 2 === 0 ? BURST_MAIN : BURST_HOT;

        canvas.line(CENTRE_X, CENTRE_Y, x, y, colour);
        canvas.line(CENTRE_X + 1, CENTRE_Y, x + 1, y, colour);
    }
}

function drawBomb(canvas) {
    outlinedDisc(canvas, CENTRE_X, 60, 20, BOMB);
    canvas.disc(CENTRE_X - 7, 54, 8, BOMB_HIGHLIGHT);
    canvas.dither(CENTRE_X - 14, 62, CENTRE_X + 12, 70, BOMB, BOMB_HIGHLIGHT);
    canvas.filledRect(CENTRE_X - 6, 41, CENTRE_X + 6, 45, OUTLINE);
    canvas.filledRect(CENTRE_X - 5, 42, CENTRE_X + 5, 44, BOMB_HIGHLIGHT);
}

function drawFuse(canvas) {
    canvas.line(52, 43, 58, 35, OUTLINE);
    canvas.line(57, 36, 64, 27, OUTLINE);
    canvas.line(52, 42, 58, 34, FUSE);
    canvas.line(57, 35, 64, 26, FUSE);
    canvas.line(64, 26, 69, 25, SPARK);
    canvas.line(66, 23, 67, 29, SPARK);
    canvas.line(64, 24, 68, 28, SPARK_CORE);
}

function drawCat(canvas) {
    outlinedDisc(canvas, 32, 28, 5, FUR);
    outlinedDisc(canvas, 48, 28, 5, FUR);
    outlinedDisc(canvas, CENTRE_X, 38, 14, FUR);
    canvas.dither(27, 25, 39, 31, FUR_LIGHT, FUR);
    canvas.disc(35, 36, 2, OUTLINE);
    canvas.disc(45, 36, 2, OUTLINE);
    canvas.px(34, 35, BURST_HOT);
    canvas.px(44, 35, BURST_HOT);
    canvas.disc(CENTRE_X, 42, 2, OUTLINE);
    canvas.line(37, 46, 40, 48, OUTLINE);
    canvas.line(40, 48, 43, 46, OUTLINE);
    canvas.line(26, 41, 20, 39, OUTLINE);
    canvas.line(26, 44, 20, 45, OUTLINE);
    canvas.line(54, 41, 60, 39, OUTLINE);
    canvas.line(54, 44, 60, 45, OUTLINE);
}

/**
 * Draw the exploding-kitten motif: starburst, black bomb, grey cat head and lit fuse.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    starburst(canvas);
    drawBomb(canvas);
    drawFuse(canvas);
    drawCat(canvas);
}

export default {draw};
