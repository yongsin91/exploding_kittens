import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 16;
const PLATE_LIGHT = 15;
const TOOL = 21;
const TOOL_SHADE = 20;
const WIRE = 14;
const WIRE_LIGHT = 13;
const HANDLE = 6;
const SPARK = 11;

function outlinedDisc(canvas, cx, cy, radius, fill) {
    canvas.disc(cx, cy, radius + 1, OUTLINE);
    canvas.disc(cx, cy, radius, fill);
}

function drawWire(canvas) {
    canvas.hline(5, 46, 57, OUTLINE);
    canvas.hline(53, 74, 57, OUTLINE);
    canvas.hline(5, 46, 56, WIRE);
    canvas.hline(53, 74, 56, WIRE);
    canvas.hline(5, 46, 58, WIRE_LIGHT);
    canvas.hline(53, 74, 58, WIRE_LIGHT);
    canvas.hline(5, 12, 55, OUTLINE);
    canvas.hline(65, 74, 55, OUTLINE);
}

function drawCutters(canvas) {
    canvas.line(24, 84, 48, 62, OUTLINE);
    canvas.line(23, 83, 47, 61, OUTLINE);
    canvas.line(29, 80, 47, 63, HANDLE);
    canvas.line(42, 84, 51, 65, OUTLINE);
    canvas.line(41, 83, 50, 64, OUTLINE);
    canvas.line(44, 80, 50, 67, HANDLE);

    canvas.line(48, 62, 68, 38, OUTLINE);
    canvas.line(49, 63, 69, 39, OUTLINE);
    canvas.line(51, 62, 68, 39, TOOL);
    canvas.line(52, 62, 67, 40, TOOL_SHADE);
    canvas.line(46, 62, 32, 38, OUTLINE);
    canvas.line(47, 63, 33, 39, OUTLINE);
    canvas.line(49, 62, 34, 39, TOOL);
    canvas.line(48, 61, 33, 38, TOOL_SHADE);

    outlinedDisc(canvas, 49, 62, 4, TOOL);
    canvas.disc(48, 61, 2, TOOL_SHADE);
}

function drawSpark(canvas) {
    canvas.line(45, 55, 57, 55, SPARK);
    canvas.line(51, 49, 51, 61, SPARK);
    canvas.line(47, 51, 55, 59, SPARK);
    canvas.line(47, 59, 55, 51, SPARK);
    canvas.px(51, 55, OUTLINE);
}

/**
 * Draw the defuse motif: cutters snipping a green wire with a small spark.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 12, PLATE_LIGHT, PLATE);
    drawWire(canvas);
    drawCutters(canvas);
    drawSpark(canvas);
}

export default {draw};
