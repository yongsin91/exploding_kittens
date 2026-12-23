import {sparkle} from './shapes.js';

const OUTLINE = 26;
const BACK = 4;
const BACK_SHADE = 5;
const BACK_LIGHT = 3;
const SPARK = 12;

const CARD_HALF_WIDTH = 10;
const CARD_HALF_HEIGHT = 14;

function drawCard(canvas, cy) {
    const x0 = 40 - CARD_HALF_WIDTH;
    const x1 = 40 + CARD_HALF_WIDTH;
    const y0 = cy - CARD_HALF_HEIGHT;
    const y1 = cy + CARD_HALF_HEIGHT;

    canvas.filledRect(x0 - 1, y0 - 1, x1 + 1, y1 + 1, OUTLINE);
    canvas.filledRect(x0, y0, x1, y1, BACK);
    canvas.hline(x0, x1, y0, BACK_LIGHT);
    canvas.hline(x0, x1, y1, BACK_SHADE);
    canvas.rect(x0 + 4, y0 + 4, x1 - 4, y1 - 4, BACK_SHADE);
    canvas.disc(40, cy, 3, BACK_LIGHT);
}

function drawTrail(canvas, frame, bottom) {
    for (let i = 0; i < 4; i += 1) {
        const x = 32 + ((i * 13 + frame * 7) % 16);
        const y = bottom + 7 + i * 7;

        if (y < 108) {
            sparkle(canvas, x, y, SPARK);
        }
    }
}

/**
 * Draw one draw frame: a card back rises out of the deck with a sparkle trail.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} frame - Zero-based frame index
 */
export function draw(canvas, frame) {
    if (frame === 7) {
        return;
    }

    const cy = 84 - frame * 7;

    drawCard(canvas, cy);
    drawTrail(canvas, frame, cy + CARD_HALF_HEIGHT);
    canvas.outline(OUTLINE);
}

export default {draw};
