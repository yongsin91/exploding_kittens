import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE_BASE = 8;
const PLATE_HIGHLIGHT = 9;
const RING = 12;
const PAW = 3;
const PAW_HIGHLIGHT = 31;
const STUD = 4;

const CENTRE_X = 40;
const CENTRE_Y = 56;
const PAW_Y = 64;

/**
 * Draw a disc with a one-pixel outline.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} cx - Centre column
 * @param {number} cy - Centre row
 * @param {number} radius - Radius in pixels
 * @param {number} colour - Palette index
 */
function outlinedDisc(canvas, cx, cy, radius, colour) {
    canvas.disc(cx, cy, radius + 1, OUTLINE);
    canvas.disc(cx, cy, radius, colour);
}

/**
 * Draw the centred paw print: one pad plus four toes, top-left highlight.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
function drawPaw(canvas) {
    outlinedDisc(canvas, CENTRE_X, PAW_Y, 9, PAW);
    canvas.disc(CENTRE_X - 2, PAW_Y - 3, 4, PAW_HIGHLIGHT);

    const toes = [
        [-13, -12, 4],
        [-5, -18, 4],
        [5, -18, 4],
        [13, -12, 4]
    ];

    toes.forEach(([dx, dy, radius]) => {
        outlinedDisc(canvas, CENTRE_X + dx, PAW_Y + dy, radius, PAW);
        canvas.disc(CENTRE_X + dx - 1, PAW_Y + dy - 1, radius - 2, PAW_HIGHLIGHT);
    });
}

/**
 * Draw the card back motif: red plate, ring, paw print, corner studs.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE_BASE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 15, PLATE_HIGHLIGHT, PLATE_BASE);
    canvas.dither(ART_X0, ART_Y1 - 7, ART_X1, ART_Y1, PLATE_BASE, PLATE_HIGHLIGHT);

    canvas.circle(CENTRE_X, CENTRE_Y, 30, RING);
    canvas.circle(CENTRE_X, CENTRE_Y, 29, OUTLINE);

    drawPaw(canvas);

    const studs = [
        [ART_X0 + 6, ART_Y0 + 6],
        [ART_X1 - 6, ART_Y0 + 6],
        [ART_X0 + 6, ART_Y1 - 6],
        [ART_X1 - 6, ART_Y1 - 6]
    ];

    studs.forEach(([x, y]) => outlinedDisc(canvas, x, y, 3, STUD));
}

export default {draw};
