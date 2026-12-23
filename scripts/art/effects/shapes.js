export const OUTLINE = 26;

/**
 * Draw a three-pixel-wide line so the outline pass leaves a coloured core.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} x0 - Start column
 * @param {number} y0 - Start row
 * @param {number} x1 - End column
 * @param {number} y1 - End row
 * @param {number} colour - Palette index
 */
export function thickLine(canvas, x0, y0, x1, y1, colour) {
    canvas.line(x0, y0, x1, y1, colour);
    canvas.line(x0 + 1, y0, x1 + 1, y1, colour);
    canvas.line(x0, y0 + 1, x1, y1 + 1, colour);
}

/**
 * Draw a five-pixel plus shape whose centre survives the outline pass.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} x - Centre column
 * @param {number} y - Centre row
 * @param {number} colour - Palette index
 */
export function sparkle(canvas, x, y, colour) {
    canvas.px(x, y, colour);
    canvas.px(x - 1, y, colour);
    canvas.px(x + 1, y, colour);
    canvas.px(x, y - 1, colour);
    canvas.px(x, y + 1, colour);
}

/**
 * Draw a filled disc with a one-pixel outline ring.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} cx - Centre column
 * @param {number} cy - Centre row
 * @param {number} radius - Fill radius
 * @param {number} fill - Palette index for the fill
 */
export function outlinedDisc(canvas, cx, cy, radius, fill) {
    canvas.disc(cx, cy, radius + 1, OUTLINE);
    canvas.disc(cx, cy, radius, fill);
}

/**
 * Draw a burst of eight thick rays around a point.
 * @param {import('../canvas.js').PixelCanvas} canvas - Target canvas
 * @param {number} cx - Centre column
 * @param {number} cy - Centre row
 * @param {number} inner - Inner radius
 * @param {number} outer - Outer radius
 * @param {number} colour - Palette index
 * @param {number} [phase] - Rotation offset in degrees
 */
export function starburst(canvas, cx, cy, inner, outer, colour, phase = 0) {
    for (let i = 0; i < 8; i += 1) {
        const angle = ((phase + i * 45) * Math.PI) / 180;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);

        thickLine(
            canvas,
            Math.round(cx + cos * inner),
            Math.round(cy + sin * inner),
            Math.round(cx + cos * outer),
            Math.round(cy + sin * outer),
            colour
        );
    }
}
