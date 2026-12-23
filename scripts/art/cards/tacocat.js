import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 2;
const PLATE_LIGHT = 3;
const SHELL = 5;
const SHELL_INNER = 4;
const FILLING = 14;
const FILLING_LIGHT = 13;
const FUR = 24;
const FUR_LIGHT = 23;
const CHEEK = 30;
const GLINT = 20;

const CENTRE_X = 40;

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

function ellipse(canvas, cx, cy, radiusX, radiusY, fill) {
    for (let dy = -radiusY; dy <= radiusY; dy += 1) {
        const span = Math.round(
            radiusX * Math.sqrt(Math.max(0, 1 - (dy * dy) / (radiusY * radiusY)))
        );
        canvas.hline(cx - span, cx + span, cy + dy, fill);
    }
}

function drawShell(canvas) {
    canvas.disc(CENTRE_X, 52, 24, OUTLINE);
    canvas.disc(CENTRE_X, 52, 23, SHELL);
    canvas.dither(16, 36, 24, 54, SHELL, SHELL_INNER);
    canvas.disc(CENTRE_X, 49, 19, OUTLINE);
    canvas.disc(CENTRE_X, 49, 18, SHELL_INNER);
}

function drawFilling(canvas) {
    ellipse(canvas, CENTRE_X, 42, 17, 9, OUTLINE);
    ellipse(canvas, CENTRE_X, 42, 16, 8, FILLING);
    canvas.dither(26, 38, 54, 46, FILLING_LIGHT, FILLING);
}

function drawFace(canvas) {
    triangle(canvas, 29, 16, 30, 8, FUR);
    triangle(canvas, 51, 16, 30, 8, FUR);
    outlinedDisc(canvas, CENTRE_X, 36, 13, FUR);
    canvas.dither(30, 26, 44, 38, FUR_LIGHT, FUR);
    canvas.disc(34, 36, 3, GLINT);
    canvas.disc(46, 36, 3, GLINT);
    canvas.disc(35, 37, 2, OUTLINE);
    canvas.disc(47, 37, 2, OUTLINE);
    canvas.px(34, 35, FUR_LIGHT);
    canvas.px(46, 35, FUR_LIGHT);
    canvas.disc(CENTRE_X, 42, 2, CHEEK);
    canvas.line(37, 46, 40, 48, OUTLINE);
    canvas.line(40, 48, 43, 46, OUTLINE);
    canvas.line(27, 41, 20, 39, OUTLINE);
    canvas.line(27, 44, 20, 46, OUTLINE);
    canvas.line(53, 41, 60, 39, OUTLINE);
    canvas.line(53, 44, 60, 46, OUTLINE);
    canvas.disc(30, 43, 2, CHEEK);
    canvas.disc(50, 43, 2, CHEEK);
}

function drawShellFront(canvas) {
    for (let x = 16; x <= 64; x += 1) {
        const span = Math.sqrt(Math.max(0, 24 * 24 - (x - CENTRE_X) * (x - CENTRE_X)));
        const bottom = 52 + Math.round(span * 0.8);
        const top = bottom - 9;

        canvas.vline(x, top, bottom, SHELL);
        canvas.px(x, top, OUTLINE);
        canvas.px(x, top + 6, SHELL_INNER);
    }

    canvas.dither(22, 62, 58, 68, SHELL, SHELL_INNER);
}

/**
 * Draw the tacocat motif: a cat face peeking out of a folded taco shell.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 12, PLATE_LIGHT, PLATE);
    drawShell(canvas);
    drawFilling(canvas);
    drawFace(canvas);
    drawShellFront(canvas);
}

export default {draw};
