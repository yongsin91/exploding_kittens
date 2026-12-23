import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 28;
const PLATE_LIGHT = 29;
const BALL = 18;
const BALL_SHADE = 17;
const EYE = 20;
const EYE_IRIS = 24;
const GLINT = 19;
const BASE = 29;

const CENTRE_X = 40;
const CENTRE_Y = 42;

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

function drawBall(canvas) {
    outlinedDisc(canvas, CENTRE_X, CENTRE_Y, 24, BALL);
    canvas.dither(21, 23, 39, 35, BALL_SHADE, BALL);
    canvas.dither(45, 45, 58, 60, BALL, BALL_SHADE);
    canvas.disc(30, 30, 5, BALL_SHADE);
}

function drawEye(canvas) {
    ellipse(canvas, CENTRE_X, CENTRE_Y, 14, 8, OUTLINE);
    ellipse(canvas, CENTRE_X, CENTRE_Y, 13, 7, EYE);
    canvas.disc(CENTRE_X, CENTRE_Y, 5, EYE_IRIS);
    canvas.vline(CENTRE_X, CENTRE_Y - 5, CENTRE_Y + 5, OUTLINE);
    canvas.vline(CENTRE_X + 1, CENTRE_Y - 5, CENTRE_Y + 5, OUTLINE);
    canvas.px(CENTRE_X - 2, CENTRE_Y - 2, EYE);
    canvas.px(CENTRE_X - 3, CENTRE_Y - 1, EYE);
}

function glint(canvas, x, y) {
    canvas.px(x, y, GLINT);
    canvas.hline(x - 2, x + 2, y, GLINT);
    canvas.vline(x, y - 2, y + 2, GLINT);
}

function drawBase(canvas) {
    canvas.filledRect(24, 66, 56, 80, OUTLINE);
    canvas.filledRect(26, 64, 54, 78, BASE);
    canvas.hline(28, 52, 65, OUTLINE);
    canvas.dither(28, 70, 52, 78, BASE, PLATE);
    canvas.filledRect(20, 78, 60, 82, OUTLINE);
    canvas.filledRect(23, 78, 57, 80, BASE);
}

/**
 * Draw the see-the-future motif: a crystal ball with a cat eye on a base.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 12, PLATE_LIGHT, PLATE);
    drawBase(canvas);
    drawBall(canvas);
    drawEye(canvas);
    glint(canvas, 18, 22);
    glint(canvas, 62, 28);
    glint(canvas, 66, 56);
}

export default {draw};
