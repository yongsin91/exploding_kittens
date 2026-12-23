import {starburst, thickLine, outlinedDisc} from './shapes.js';

const OUTLINE = 26;
const RED = 9;
const RED_SHADE = 8;
const FIRE = 11;
const FIRE_BRIGHT = 12;
const FIRE_SHADE = 10;
const SMOKE = 24;
const SMOKE_LIGHT = 25;
const BOMB = 25;
const BOMB_LIGHT = 24;
const FUSE = 6;

const CX = 40;
const CY = 56;

function drawBomb(canvas, shrink) {
    const radius = 15 - shrink * 3;

    canvas.disc(CX, CY, radius, BOMB);
    canvas.disc(CX - 4, CY - 4, Math.max(2, radius - 5), BOMB_LIGHT);
    thickLine(canvas, CX + 7, CY - radius + 1, CX + 14, CY - radius - 8, FUSE);
    canvas.disc(CX + 14, CY - radius - 8, 2, FIRE_BRIGHT);
}

function drawRings(canvas, frame) {
    const radius = 10 + frame * 7;

    if (radius >= 64) {
        return;
    }

    const ring = frame < 5 ? RED : FIRE;

    canvas.circle(CX, CY, radius, ring);
    canvas.circle(CX, CY, radius - 1, frame < 5 ? RED_SHADE : FIRE_SHADE);
}

function drawCore(canvas, frame) {
    const radius = Math.max(0, 18 - (frame - 3) * 3);

    if (radius <= 0) {
        return;
    }

    canvas.disc(CX, CY, radius, FIRE);
    canvas.disc(CX, CY, Math.max(1, radius - 4), FIRE_BRIGHT);
}

function drawSmoke(canvas, frame) {
    const puffs = [
        [24, 40, 8],
        [56, 38, 7],
        [34, 82, 6],
        [50, 84, 8]
    ];

    puffs.forEach(([x, y, radius], index) => {
        const size = Math.max(1, radius - (frame - 8) * 2 - (index % 2));

        outlinedDisc(canvas, x, y, size, index % 2 === 0 ? SMOKE : SMOKE_LIGHT);
    });
}

/**
 * Draw one explosion frame: bomb, expanding shockwave, starburst, smoke.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} frame - Zero-based frame index
 */
export function draw(canvas, frame) {
    if (frame === 11) {
        return;
    }

    if (frame <= 3) {
        drawBomb(canvas, frame);
    }

    drawRings(canvas, frame);

    if (frame >= 2) {
        starburst(
            canvas,
            CX,
            CY,
            10 + frame * 2,
            14 + frame * 4,
            frame < 5 ? RED : FIRE,
            frame * 8
        );
    }

    if (frame >= 3 && frame <= 9) {
        drawCore(canvas, frame);
    }

    if (frame >= 8) {
        drawSmoke(canvas, frame);
    }

    canvas.outline(OUTLINE);
}

export default {draw};
