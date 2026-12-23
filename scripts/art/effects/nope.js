import {thickLine} from './shapes.js';

const OUTLINE = 26;
const SKIN = 3;
const SKIN_SHADE = 31;
const SIGNAL = 27;
const SIGNAL_SHADE = 8;

function drawFinger(canvas, x, top, bottom) {
    canvas.filledRect(x, top, x + 4, bottom, SKIN);
    canvas.vline(x + 1, top + 1, bottom - 1, SKIN_SHADE);
}

function drawHand(canvas, offset) {
    const top = 36 + offset;

    canvas.filledRect(26, top, 54, top + 26, SKIN);
    canvas.dither(27, top + 1, 33, top + 25, SKIN_SHADE, SKIN);
    canvas.filledRect(26, top + 16, 36, top + 26, SKIN);

    drawFinger(canvas, 27, top - 16, top + 4);
    drawFinger(canvas, 34, top - 22, top + 2);
    drawFinger(canvas, 41, top - 20, top + 2);
    drawFinger(canvas, 48, top - 13, top + 4);

    thickLine(canvas, 27, top + 18, 16, top + 10, SKIN);
    canvas.hline(30, 37, top + 15, SKIN_SHADE);
    canvas.hline(42, 49, top + 15, SKIN_SHADE);
}

function drawCross(canvas, frame) {
    const size = 7 + frame * 5;
    const cx = 40;
    const cy = 54 + Math.round(frame * 1.5);

    thickLine(canvas, cx - size, cy - size, cx + size, cy + size, SIGNAL);
    thickLine(canvas, cx + size, cy - size, cx - size, cy + size, SIGNAL);
    canvas.line(cx - size + 2, cy - size + 2, cx + size - 2, cy + size - 2, SIGNAL_SHADE);
    canvas.line(cx + size - 2, cy - size + 2, cx - size + 2, cy + size - 2, SIGNAL_SHADE);
}

/**
 * Draw one nope frame: a stop hand stamps down as the signal cross grows.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} frame - Zero-based frame index
 */
export function draw(canvas, frame) {
    if (frame === 7) {
        return;
    }

    drawHand(canvas, frame * 4);
    drawCross(canvas, frame);
    canvas.outline(OUTLINE);
}

export default {draw};
