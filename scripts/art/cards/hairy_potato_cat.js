import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 14;
const PLATE_LIGHT = 13;
const BODY = 4;
const BODY_LIGHT = 31;
const BODY_SHADE = 32;
const HAIR = 6;
const HAIR_LIGHT = 7;
const EYE = 20;

const CENTRE_X = 40;
const CENTRE_Y = 48;

function outlinedDisc(canvas, cx, cy, radius, fill) {
    canvas.disc(cx, cy, radius + 1, OUTLINE);
    canvas.disc(cx, cy, radius, fill);
}

function ellipse(canvas, cx, cy, radiusX, radiusY, fill) {
    for (let dy = -radiusY; dy <= radiusY; dy += 1) {
        const span = Math.round(
            radiusX * Math.sqrt(Math.max(0, 1 - (dy * dy) / (radiusY * radiusY)))
        );
        canvas.hline(cx - span, cx + span, cy + dy, fill);
    }
}

function triangle(canvas, apexX, apexY, baseY, halfBase, fill) {
    for (let y = apexY; y <= baseY; y += 1) {
        const half = Math.round(((y - apexY) * halfBase) / (baseY - apexY));
        canvas.hline(apexX - half, apexX + half, y, fill);
    }

    canvas.line(apexX, apexY - 1, apexX - halfBase, baseY + 1, OUTLINE);
    canvas.line(apexX, apexY - 1, apexX + halfBase, baseY + 1, OUTLINE);
    canvas.hline(apexX - halfBase, apexX + halfBase, baseY + 1, OUTLINE);
}

function drawBody(canvas) {
    triangle(canvas, 30, 26, 40, 8, BODY);
    triangle(canvas, 50, 26, 40, 8, BODY);
    ellipse(canvas, CENTRE_X, CENTRE_Y, 24, 27, OUTLINE);
    ellipse(canvas, CENTRE_X, CENTRE_Y, 23, 26, BODY);
    canvas.dither(20, 28, 36, 46, BODY_LIGHT, BODY);
    canvas.dither(44, 56, 58, 70, BODY, BODY_SHADE);
    canvas.disc(27, 34, 6, BODY);
    canvas.disc(53, 34, 6, BODY_SHADE);
}

function drawHair(canvas) {
    const strands = [
        [31, 24, 27, 14],
        [36, 22, 34, 11],
        [44, 22, 46, 11],
        [49, 24, 53, 14],
        [56, 30, 63, 24],
        [58, 40, 67, 38],
        [24, 30, 17, 24],
        [22, 40, 13, 38],
        [58, 58, 66, 60],
        [24, 60, 16, 62]
    ];

    strands.forEach(([x0, y0, x1, y1], index) => {
        const colour = index % 2 === 0 ? HAIR : HAIR_LIGHT;

        canvas.line(x0, y0, x1, y1, OUTLINE);
        canvas.line(x0, y0 - 1, x1, y1 - 1, colour);
    });

    canvas.dither(30, 22, 50, 27, HAIR, HAIR_LIGHT);
}

function drawStubble(canvas) {
    const dashes = [
        [22, 54, 25, 54],
        [28, 58, 31, 58],
        [34, 61, 37, 61],
        [43, 61, 46, 61],
        [49, 58, 52, 58],
        [55, 54, 58, 54],
        [30, 65, 33, 65],
        [41, 67, 44, 67],
        [50, 65, 53, 65],
        [26, 50, 28, 49],
        [52, 50, 54, 49]
    ];

    dashes.forEach(([x0, y0, x1, y1], index) => {
        canvas.line(x0, y0, x1, y1, index % 2 === 0 ? HAIR : HAIR_LIGHT);
    });
}

function drawFace(canvas) {
    outlinedDisc(canvas, 32, 43, 4, OUTLINE);
    outlinedDisc(canvas, 48, 43, 4, OUTLINE);
    canvas.disc(32, 43, 3, EYE);
    canvas.disc(48, 43, 3, EYE);
    canvas.disc(33, 44, 2, OUTLINE);
    canvas.disc(49, 44, 2, OUTLINE);
    canvas.px(31, 42, BODY_LIGHT);
    canvas.px(47, 42, BODY_LIGHT);
    canvas.disc(CENTRE_X, 52, 2, BODY_SHADE);
    canvas.line(36, 55, 40, 57, OUTLINE);
    canvas.line(40, 57, 44, 55, OUTLINE);
    canvas.line(27, 49, 20, 47, HAIR);
    canvas.line(27, 52, 20, 54, HAIR);
    canvas.line(53, 49, 60, 47, HAIR);
    canvas.line(53, 52, 60, 54, HAIR);
}

/**
 * Draw the hairy-potato-cat motif: a hairy potato with cat eyes and stubble.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 12, PLATE_LIGHT, PLATE);
    drawBody(canvas);
    drawHair(canvas);
    drawStubble(canvas);
    drawFace(canvas);
}

export default {draw};
