export const OUTLINE_INDEX = 26;
export const ACCENT_INDEX = 12;

export const ART_X0 = 3;
export const ART_Y0 = 3;
export const ART_X1 = 76;
export const ART_Y1 = 108;

/**
 * Draw the full-bleed card frame: outer outline, 2-px accent border, art window.
 * @param {import('./canvas.js').PixelCanvas} canvas - Target canvas
 */
export function drawFrame(canvas) {
    const right = canvas.width - 1;
    const bottom = canvas.height - 1;

    canvas.rect(0, 0, right, bottom, OUTLINE_INDEX);
    canvas.rect(1, 1, right - 1, bottom - 1, ACCENT_INDEX);
    canvas.rect(2, 2, right - 2, bottom - 2, ACCENT_INDEX);
}
