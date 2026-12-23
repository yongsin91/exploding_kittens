export const AVATAR_SIZE = 48;

/**
 * Fill a triangle row by row between an apex and a horizontal base.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} apexX - Apex column
 * @param {number} apexY - Apex row
 * @param {number} baseY - Base row
 * @param {number} halfBase - Half the base width in pixels
 * @param {number} fill - Palette index
 */
export function triangle(canvas, apexX, apexY, baseY, halfBase, fill) {
    for (let y = apexY; y <= baseY; y += 1) {
        const half = Math.round(((y - apexY) * halfBase) / (baseY - apexY));
        canvas.hline(apexX - half, apexX + half, y, fill);
    }
}

/**
 * Fill an ellipse row by row.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} cx - Centre column
 * @param {number} cy - Centre row
 * @param {number} radiusX - Horizontal radius
 * @param {number} radiusY - Vertical radius
 * @param {number} fill - Palette index
 */
export function ellipse(canvas, cx, cy, radiusX, radiusY, fill) {
    for (let dy = -radiusY; dy <= radiusY; dy += 1) {
        const span = Math.round(
            radiusX * Math.sqrt(Math.max(0, 1 - (dy * dy) / (radiusY * radiusY)))
        );
        canvas.hline(cx - span, cx + span, cy + dy, fill);
    }
}

/**
 * Fill a disc with three dithered diagonal bands (top-left light, lower-right shadow).
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} cx - Centre column
 * @param {number} cy - Centre row
 * @param {number} radius - Radius in pixels
 * @param {number} light - Light-band palette index
 * @param {number} base - Mid-band palette index
 * @param {number} shade - Shadow-band palette index
 */
export function bandedDisc(canvas, cx, cy, radius, light, base, shade) {
    for (let dy = -radius; dy <= radius; dy += 1) {
        const span = Math.floor(Math.sqrt(Math.max(0, radius * radius - dy * dy)));

        for (let dx = -span; dx <= span; dx += 1) {
            const x = cx + dx;
            const y = cy + dy;
            const position = (dx + dy + radius) / (2 * radius);
            const checker = (x + y) % 2 === 0;
            let fill = base;

            if (position < 0.28) {
                fill = light;
            } else if (position < 0.4) {
                fill = checker ? light : base;
            } else if (position < 0.6) {
                fill = base;
            } else if (position < 0.72) {
                fill = checker ? base : shade;
            } else {
                fill = shade;
            }

            canvas.px(x, y, fill);
        }
    }
}

/**
 * Draw a chunky cat head with pointed ears.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {Object} options - Head geometry and colours
 * @param {number} [options.cx] - Head centre column
 * @param {number} [options.cy] - Head centre row
 * @param {number} [options.radius] - Head radius
 * @param {number} options.light - Light-band fur index
 * @param {number} options.base - Base fur index
 * @param {number} options.shade - Shadow-band fur index
 * @param {number} options.inner - Inner-ear palette index
 */
export function catHead(canvas, options) {
    const {cx = 24, cy = 28, radius = 12, light, base, shade, inner} = options;
    const earBase = cy - radius + 3;

    triangle(canvas, cx - 8, cy - radius - 7, earBase, 5, base);
    triangle(canvas, cx + 8, cy - radius - 7, earBase, 5, base);
    triangle(canvas, cx - 8, cy - radius - 3, earBase - 1, 2, inner);
    triangle(canvas, cx + 8, cy - radius - 3, earBase - 1, 2, inner);
    bandedDisc(canvas, cx, cy, radius, light, base, shade);
}

/**
 * Draw cat eyes, glints, nose and mouth.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {Object} [options] - Face geometry and colours
 * @param {number} [options.cx] - Face centre column
 * @param {number} [options.cy] - Eye row
 * @param {number} [options.eye] - Eye palette index
 * @param {number} [options.glint] - Eye glint palette index
 * @param {number} [options.nose] - Nose palette index
 * @param {number} [options.line] - Mouth/whisker palette index
 */
export function catFace(canvas, options = {}) {
    const {cx = 24, cy = 29, eye = 26, glint = 20, nose = 30, line = 26} = options;

    canvas.disc(cx - 5, cy, 2, eye);
    canvas.disc(cx + 5, cy, 2, eye);
    canvas.px(cx - 6, cy - 1, glint);
    canvas.px(cx + 4, cy - 1, glint);
    canvas.px(cx, cy + 4, nose);
    canvas.px(cx - 1, cy + 4, nose);
    canvas.line(cx, cy + 5, cx - 2, cy + 7, line);
    canvas.line(cx, cy + 5, cx + 2, cy + 7, line);
}

/**
 * Draw a filled trapezoid crown, used for hats.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} topY - Top row
 * @param {number} bottomY - Bottom row
 * @param {number} topHalf - Half width at the top
 * @param {number} bottomHalf - Half width at the bottom
 * @param {number} cx - Centre column
 * @param {number} fill - Palette index
 */
export function trapezoid(canvas, topY, bottomY, topHalf, bottomHalf, cx, fill) {
    for (let y = topY; y <= bottomY; y += 1) {
        const progress = (y - topY) / (bottomY - topY);
        const half = Math.round(topHalf + (bottomHalf - topHalf) * progress);

        canvas.hline(cx - half, cx + half, y, fill);
    }
}
