import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 22;
const PLATE_LIGHT = 23;
const CARD = 21;
const CARD_LIGHT = 20;
const ARROW = 28;
const ARROW_LIGHT = 29;

function drawCard(canvas, x0, y0, x1, y1) {
    canvas.filledRect(x0 - 1, y0 - 1, x1 + 1, y1 + 1, OUTLINE);
    canvas.filledRect(x0, y0, x1, y1, CARD);
    canvas.filledRect(x0 + 1, y0 + 1, x0 + 5, y1 - 1, CARD_LIGHT);
    canvas.hline(x0 + 1, x1 - 1, y0 + 1, CARD_LIGHT);
    canvas.rect(x0 + 4, y0 + 5, x1 - 4, y1 - 5, ARROW);
    canvas.disc(Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2), 3, ARROW_LIGHT);
}

function arc(canvas, cx, cy, radius, start, end, colour) {
    for (let angle = start; angle <= end; angle += 2) {
        const radians = (Math.PI * angle) / 180;
        const x = Math.round(cx + Math.cos(radians) * radius);
        const y = Math.round(cy + Math.sin(radians) * radius);

        canvas.px(x, y, colour);
        canvas.px(x, y + 1, colour);
        canvas.px(x, y + 2, colour);
        canvas.px(x + 1, y + 1, OUTLINE);
    }
}

function arrowHead(canvas, x, y, colour, direction) {
    canvas.line(x, y, x - 5 * direction, y - 4, OUTLINE);
    canvas.line(x, y, x - 5 * direction, y + 4, OUTLINE);
    canvas.line(x, y, x - 4 * direction, y - 3, colour);
    canvas.line(x, y, x - 4 * direction, y + 3, colour);
}

function motionArrows(canvas) {
    arc(canvas, 40, 52, 31, 195, 345, ARROW_LIGHT);
    arc(canvas, 40, 52, 27, 195, 345, ARROW);
    arrowHead(canvas, 70, 44, ARROW, 1);

    arc(canvas, 40, 52, 33, 15, 165, ARROW_LIGHT);
    arc(canvas, 40, 52, 29, 15, 165, ARROW);
    arrowHead(canvas, 10, 60, ARROW_LIGHT, -1);
}

/**
 * Draw the shuffle motif: two cards swapping inside curved motion arrows.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 10, PLATE_LIGHT, PLATE);
    drawCard(canvas, 17, 34, 35, 68);
    drawCard(canvas, 45, 40, 63, 74);
    motionArrows(canvas);
}

export default {draw};
