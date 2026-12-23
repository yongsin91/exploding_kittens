import {thickLine} from './shapes.js';

const OUTLINE = 26;
const CARD = 21;
const CARD_LIGHT = 20;
const ARC = 28;
const ARC_LIGHT = 29;
const CARD_HALF_WIDTH = 9;
const CARD_HALF_HEIGHT = 13;

function drawCard(canvas, cx, cy) {
    const x0 = cx - CARD_HALF_WIDTH;
    const y0 = cy - CARD_HALF_HEIGHT;
    const x1 = cx + CARD_HALF_WIDTH;
    const y1 = cy + CARD_HALF_HEIGHT;

    canvas.filledRect(x0 - 1, y0 - 1, x1 + 1, y1 + 1, OUTLINE);
    canvas.filledRect(x0, y0, x1, y1, CARD);
    canvas.filledRect(x0 + 1, y0 + 1, x0 + 5, y1 - 1, CARD_LIGHT);
    canvas.rect(x0 + 4, y0 + 4, x1 - 4, y1 - 4, ARC);
    canvas.disc(cx, cy, 2, ARC_LIGHT);
}

function drawChevron(canvas, x, y, direction, colour) {
    thickLine(canvas, x, y, x + 5 * direction, y - 5, colour);
    thickLine(canvas, x, y, x + 5 * direction, y + 5, colour);
}

function drawMotionMarks(canvas, frame) {
    const shift = frame % 4;
    const colour = frame % 2 === 0 ? ARC : ARC_LIGHT;

    drawChevron(canvas, 8 + shift, 38, 1, colour);
    drawChevron(canvas, 72 - shift, 70, -1, colour);
}

/**
 * Draw one shuffle frame: two card silhouettes swap along arcs.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} frame - Zero-based frame index
 */
export function draw(canvas, frame) {
    if (frame === 9) {
        return;
    }

    const progress = frame / 8;
    const arc = Math.sin(Math.PI * progress);
    const left = 24 + Math.round(32 * progress);
    const right = 56 - Math.round(32 * progress);

    drawMotionMarks(canvas, frame);
    drawCard(canvas, left, 58 - Math.round(arc * 22));
    drawCard(canvas, right, 58 + Math.round(arc * 14));
    canvas.outline(OUTLINE);
}

export default {draw};
