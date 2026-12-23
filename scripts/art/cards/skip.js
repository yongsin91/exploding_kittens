import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 22;
const PLATE_LIGHT = 23;
const ARROW = 11;
const ARROW_SHADE = 10;
const GAP = 24;
const GAP_DEEP = 25;

function outlinedChevron(canvas, x0, y0, x1, y1) {
    const midY = Math.round((y0 + y1) / 2);

    [-3, -2, -1, 0, 1, 2, 3].forEach((offset) => {
        canvas.line(x0, y0 + offset, x1, midY + offset, OUTLINE);
        canvas.line(x1, midY + offset, x0, y1 + offset, OUTLINE);
    });
    [-1, 0, 1].forEach((offset) => {
        canvas.line(x0, y0 + offset, x1, midY + offset, ARROW);
        canvas.line(x1, midY + offset, x0, y1 + offset, ARROW);
    });
    canvas.line(x0, y1 + 1, x1, midY + 1, ARROW_SHADE);
    canvas.line(x0, y1 + 2, x1, midY + 2, ARROW_SHADE);
    canvas.line(x1, midY - 1, x0, y0 - 1, ARROW_SHADE);
}

function drawGap(canvas) {
    canvas.filledRect(25, 63, 55, 88, OUTLINE);
    canvas.filledRect(27, 65, 53, 86, GAP);
    canvas.dither(27, 70, 53, 86, GAP, GAP_DEEP);
    canvas.hline(27, 53, 65, GAP_DEEP);
}

/**
 * Draw the skip motif: double chevron arrow stepping over a dark gap.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 12, PLATE_LIGHT, PLATE);
    drawGap(canvas);
    outlinedChevron(canvas, 9, 18, 36, 48);
    outlinedChevron(canvas, 30, 22, 57, 52);
}

export default {draw};
