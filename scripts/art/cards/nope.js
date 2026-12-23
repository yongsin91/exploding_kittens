import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 25;
const PLATE_LIGHT = 24;
const SIGNAL = 27;
const SIGNAL_SHADE = 8;
const SKIN = 3;
const SKIN_LIGHT = 31;

const CENTRE_X = 40;
const CENTRE_Y = 48;

function drawSignal(canvas) {
    canvas.disc(CENTRE_X, CENTRE_Y, 29, SIGNAL);
    canvas.circle(CENTRE_X, CENTRE_Y, 30, OUTLINE);
    canvas.line(19, 69, 61, 27, OUTLINE);
    canvas.line(18, 69, 60, 27, OUTLINE);
    canvas.line(20, 68, 60, 28, SIGNAL_SHADE);
    canvas.line(22, 68, 60, 30, SIGNAL_SHADE);
}

function finger(canvas, x, top, height) {
    canvas.filledRect(x - 1, top - 1, x + 5, top + height, OUTLINE);
    canvas.filledRect(x, top, x + 4, top + height - 1, SKIN);
    canvas.vline(x, top + 1, top + height - 2, SKIN_LIGHT);
}

function drawHand(canvas) {
    canvas.filledRect(27, 43, 53, 67, OUTLINE);
    canvas.filledRect(29, 45, 51, 64, SKIN);
    canvas.disc(40, 61, 10, OUTLINE);
    canvas.disc(40, 61, 8, SKIN);
    canvas.dither(29, 45, 34, 64, SKIN_LIGHT, SKIN);

    finger(canvas, 28, 26, 22);
    finger(canvas, 35, 21, 27);
    finger(canvas, 42, 23, 25);
    finger(canvas, 49, 29, 19);

    canvas.line(29, 53, 17, 45, OUTLINE);
    canvas.line(28, 52, 16, 44, OUTLINE);
    canvas.line(28, 54, 18, 47, SKIN);
    canvas.line(29, 55, 20, 49, SKIN_LIGHT);

    canvas.hline(31, 39, 52, OUTLINE);
    canvas.hline(41, 49, 52, OUTLINE);
    canvas.line(40, 52, 40, 58, OUTLINE);
}

/**
 * Draw the nope motif: a stop hand over a crossed-out red signal circle.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 10, PLATE_LIGHT, PLATE);
    drawSignal(canvas);
    drawHand(canvas);
}

export default {draw};
