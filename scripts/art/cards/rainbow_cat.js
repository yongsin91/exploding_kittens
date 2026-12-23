import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 17;
const PLATE_LIGHT = 18;
const BAND_OUTER = 28;
const BAND_MIDDLE = 29;
const BAND_INNER = 30;
const FUR = 24;
const FUR_LIGHT = 23;
const GLINT = 19;
const NOSE = 30;
const EYE = 20;

const CENTRE_X = 40;
const ARC_CENTRE_Y = 58;
const BAND_THICKNESS = 6;

function outlinedDisc(canvas, cx, cy, radius, fill) {
    canvas.disc(cx, cy, radius + 1, OUTLINE);
    canvas.disc(cx, cy, radius, fill);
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

function drawBand(canvas, radius, colour) {
    for (let x = CENTRE_X - radius; x <= CENTRE_X + radius; x += 1) {
        if (x < ART_X0 || x > ART_X1) {
            continue;
        }

        const offset = x - CENTRE_X;
        const lift = Math.sqrt(Math.max(0, radius * radius - offset * offset));
        const top = Math.round(ARC_CENTRE_Y - lift);

        canvas.vline(x, top - 1, top + BAND_THICKNESS, OUTLINE);
        canvas.vline(x, top, top + BAND_THICKNESS - 1, colour);
    }
}

function drawRainbow(canvas) {
    drawBand(canvas, 40, BAND_OUTER);
    drawBand(canvas, 32, BAND_MIDDLE);
    drawBand(canvas, 25, BAND_INNER);
}

function drawFace(canvas) {
    triangle(canvas, 28, 28, 42, 8, FUR);
    triangle(canvas, 52, 28, 42, 8, FUR);
    outlinedDisc(canvas, CENTRE_X, 50, 17, FUR);
    canvas.dither(28, 38, 42, 50, FUR_LIGHT, FUR);
    canvas.dither(46, 54, 56, 64, FUR, FUR_LIGHT);
    canvas.disc(34, 48, 4, EYE);
    canvas.disc(46, 48, 4, EYE);
    canvas.disc(35, 49, 2, OUTLINE);
    canvas.disc(47, 49, 2, OUTLINE);
    canvas.px(33, 46, GLINT);
    canvas.px(45, 46, GLINT);
    canvas.px(34, 47, GLINT);
    canvas.px(46, 47, GLINT);
    canvas.disc(CENTRE_X, 55, 2, NOSE);
    canvas.line(37, 59, 40, 61, OUTLINE);
    canvas.line(40, 61, 43, 59, OUTLINE);
    canvas.line(26, 53, 19, 51, OUTLINE);
    canvas.line(26, 56, 19, 58, OUTLINE);
    canvas.line(54, 53, 61, 51, OUTLINE);
    canvas.line(54, 56, 61, 58, OUTLINE);
    canvas.disc(31, 57, 2, NOSE);
    canvas.disc(49, 57, 2, NOSE);
}

/**
 * Draw the rainbow-cat motif: a cat head framed by arched rainbow bands.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 12, PLATE_LIGHT, PLATE);
    drawRainbow(canvas);
    drawFace(canvas);
}

export default {draw};
