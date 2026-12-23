export const FRAME_WIDTH = 80;
export const FRAME_HEIGHT = 112;

/**
 * Pixel offset of a frame inside a horizontal strip.
 * @param {number} frameIndex - Zero-based frame index
 * @returns {number} Left edge in pixels
 */
export function frameOffset(frameIndex) {
    if (!Number.isInteger(frameIndex) || frameIndex < 0) {
        throw new Error(`frame index must be a non-negative integer: ${frameIndex}`);
    }

    return frameIndex * FRAME_WIDTH;
}

/**
 * Dimensions of a horizontal effect strip.
 * @param {number} frameCount - Number of frames in the strip
 * @returns {{width: number, height: number}} Strip dimensions
 */
export function stripDimensions(frameCount) {
    if (!Number.isInteger(frameCount) || frameCount < 1) {
        throw new Error(`frame count must be a positive integer: ${frameCount}`);
    }

    return {width: frameCount * FRAME_WIDTH, height: FRAME_HEIGHT};
}

/**
 * Whether every pixel in a canvas is fully transparent.
 * @param {import('../canvas.js').PixelCanvas} canvas - Canvas to inspect
 * @returns {boolean} True when the canvas is empty
 */
export function isBlankCanvas(canvas) {
    for (let i = 3; i < canvas.data.length; i += 4) {
        if (canvas.data[i] !== 0) {
            return false;
        }
    }

    return true;
}

/**
 * Copy one 80x112 frame into a horizontal strip at the frame's slot.
 * @param {import('../canvas.js').PixelCanvas} strip - Target strip canvas
 * @param {import('../canvas.js').PixelCanvas} frame - Source frame canvas
 * @param {number} frameIndex - Zero-based frame slot
 */
export function copyFrame(strip, frame, frameIndex) {
    if (frame.width !== FRAME_WIDTH || frame.height !== FRAME_HEIGHT) {
        throw new Error(`frame must be ${FRAME_WIDTH}x${FRAME_HEIGHT}`);
    }

    const left = frameOffset(frameIndex);
    const frameCount = strip.width / FRAME_WIDTH;

    if (strip.height !== FRAME_HEIGHT || frameIndex >= frameCount) {
        throw new Error(`frame ${frameIndex} does not fit the strip`);
    }

    for (let y = 0; y < FRAME_HEIGHT; y += 1) {
        const sourceStart = y * FRAME_WIDTH * 4;
        const targetStart = (y * strip.width + left) * 4;

        frame.data.copy(strip.data, targetStart, sourceStart, sourceStart + FRAME_WIDTH * 4);
    }
}
