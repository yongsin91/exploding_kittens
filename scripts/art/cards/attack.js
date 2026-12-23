import {ART_X0, ART_Y0, ART_X1, ART_Y1} from '../frame.js';

const OUTLINE = 26;
const PLATE = 22;
const PLATE_LIGHT = 23;
const SLASH = 9;
const SLASH_SHADE = 8;
const SPIKE = 10;

const CENTRE_X = 40;
const CENTRE_Y = 50;

function spike(canvas, angle, length, halfWidth) {
    const tipX = Math.round(CENTRE_X + Math.cos(angle) * length);
    const tipY = Math.round(CENTRE_Y + Math.sin(angle) * length);
    const baseX = Math.round(CENTRE_X + Math.cos(angle) * 16);
    const baseY = Math.round(CENTRE_Y + Math.sin(angle) * 16);
    const normalX = Math.round(-Math.sin(angle) * halfWidth);
    const normalY = Math.round(Math.cos(angle) * halfWidth);

    for (let step = -halfWidth; step <= halfWidth; step += 1) {
        const offsetX = Math.round((normalX * step) / halfWidth);
        const offsetY = Math.round((normalY * step) / halfWidth);
        canvas.line(baseX + offsetX, baseY + offsetY, tipX, tipY, SPIKE);
    }
}

function spikes(canvas) {
    const angles = [0, 1, 2, 3, 4, 5, 6, 7];

    angles.forEach((index) => {
        spike(canvas, (Math.PI * 2 * index) / angles.length, 33, 5);
    });
}

function slash(canvas, x0, y0, x1, y1) {
    canvas.line(x0 - 1, y0, x1 - 1, y1, OUTLINE);
    canvas.line(x0 + 2, y0, x1 + 2, y1, OUTLINE);
    canvas.line(x0 + 3, y0, x1 + 3, y1, SLASH_SHADE);
    canvas.line(x0, y0, x1, y1, SLASH);
    canvas.line(x0 + 1, y0, x1 + 1, y1, SLASH);
}

function slashes(canvas) {
    const offsets = [-8, 0, 8];

    offsets.forEach((offset) => {
        slash(canvas, 12 + offset, 16, 58 + offset, 82);
        slash(canvas, 68 - offset, 16, 22 - offset, 82);
    });
}

/**
 * Draw the attack motif: crossed claw slashes over aggressive star spikes.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 */
export function draw(canvas) {
    canvas.filledRect(ART_X0, ART_Y0, ART_X1, ART_Y1, PLATE);
    canvas.dither(ART_X0, ART_Y0, ART_X1, ART_Y0 + 12, PLATE_LIGHT, PLATE);
    spikes(canvas);
    slashes(canvas);
}

export default {draw};
