import {thickLine, sparkle} from './shapes.js';

const OUTLINE = 26;
const WIRE = 14;
const WIRE_LIGHT = 13;
const SPARK = 12;
const SPARK_CORE = 11;
const CHECK = 13;
const CHECK_SHADE = 14;
const WIRE_Y = 56;
const CUT_X = 40;

function drawWire(canvas, gap) {
    const leftEnd = CUT_X - gap;
    const rightStart = CUT_X + gap;

    if (leftEnd >= 12) {
        canvas.filledRect(12, WIRE_Y - 2, leftEnd, WIRE_Y + 2, WIRE);
        canvas.hline(12, leftEnd, WIRE_Y - 2, WIRE_LIGHT);
    }

    if (rightStart <= 68) {
        canvas.filledRect(rightStart, WIRE_Y - 2, 68, WIRE_Y + 2, WIRE);
        canvas.hline(rightStart, 68, WIRE_Y - 2, WIRE_LIGHT);
    }
}

function drawSpark(canvas, frame) {
    if (frame < 1 || frame > 5) {
        return;
    }

    const size = 4 + frame * 4;

    canvas.disc(CUT_X, WIRE_Y, 3 + frame, SPARK_CORE);
    sparkle(canvas, CUT_X - size, WIRE_Y, SPARK);
    sparkle(canvas, CUT_X + size, WIRE_Y, SPARK);
    sparkle(canvas, CUT_X, WIRE_Y - size, SPARK);
    sparkle(canvas, CUT_X, WIRE_Y + size, SPARK);
    thickLine(canvas, CUT_X - size, WIRE_Y - size, CUT_X - 3, WIRE_Y - 3, SPARK);
    thickLine(canvas, CUT_X + 3, WIRE_Y + 3, CUT_X + size, WIRE_Y + size, SPARK);
}

function drawCheck(canvas, frame) {
    if (frame < 6) {
        return;
    }

    const length = Math.min(1, (frame - 5) / 3);
    const startX = 36;
    const startY = 44;
    const kneeX = startX - Math.round(10 * length);
    const kneeY = startY + Math.round(10 * length);
    const endX = kneeX + 16;
    const endY = kneeY - 16;

    thickLine(canvas, startX, startY, kneeX, kneeY, CHECK);
    thickLine(canvas, kneeX, kneeY, endX, endY, CHECK_SHADE);
}

/**
 * Draw one defuse frame: wire snipped, green spark burst, settling check mark.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} frame - Zero-based frame index
 */
export function draw(canvas, frame) {
    if (frame === 9) {
        return;
    }

    drawWire(canvas, Math.min(28, frame * 4));
    drawSpark(canvas, frame);
    drawCheck(canvas, frame);
    canvas.outline(OUTLINE);
}

export default {draw};
