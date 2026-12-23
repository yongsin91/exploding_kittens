import {PNG} from 'pngjs';
import {nearestColour} from '../quantise.js';
import {checkPng, expectedDimensions} from '../check-art.js';
import {P} from './palette.js';

const ALPHA_THRESHOLD = 128;

/**
 * Quantise a canvas in place: hard alpha and snap RGB to the nearest palette colour.
 * Ties resolve to the lower palette index.
 * @param {import('./canvas.js').PixelCanvas} canvas - Canvas to modify
 * @returns {{changed: number, uniqueColours: number}} Change count and distinct output colours
 */
export function quantiseCanvas(canvas) {
    const colours = new Set();
    let changed = 0;

    for (let i = 0; i < canvas.data.length; i += 4) {
        const red = canvas.data[i];
        const green = canvas.data[i + 1];
        const blue = canvas.data[i + 2];
        const alpha = canvas.data[i + 3];
        let outRed = 0;
        let outGreen = 0;
        let outBlue = 0;
        let outAlpha = 0;

        if (alpha >= ALPHA_THRESHOLD) {
            const colour = nearestColour({r: red, g: green, b: blue}, P);
            outRed = colour.r;
            outGreen = colour.g;
            outBlue = colour.b;
            outAlpha = 255;
            colours.add(`${outRed},${outGreen},${outBlue}`);
        } else {
            colours.add('transparent');
        }

        if (outRed !== red || outGreen !== green || outBlue !== blue || outAlpha !== alpha) {
            changed += 1;
        }

        canvas.data[i] = outRed;
        canvas.data[i + 1] = outGreen;
        canvas.data[i + 2] = outBlue;
        canvas.data[i + 3] = outAlpha;
    }

    return {changed, uniqueColours: colours.size};
}

/**
 * Run the check-art rules against an in-memory canvas.
 * @param {import('./canvas.js').PixelCanvas} canvas - Canvas to verify
 * @param {{width: number, height: number}|null} expected - Expected dimensions
 * @returns {{failures: string[], warnings: string[], colourCount: number}} Check results
 */
export function verifyCanvas(canvas, expected) {
    return checkPng(canvas.toPNG(), P, expected);
}

/**
 * Resolve expected dimensions for a generated asset path.
 * @param {string} file - Asset path
 * @returns {{width: number, height: number}} Expected dimensions
 */
export function dimensionsFor(file) {
    return expectedDimensions(file) || {width: 80, height: 112};
}

/**
 * Encode a canvas as a PNG buffer.
 * @param {import('./canvas.js').PixelCanvas} canvas - Canvas to encode
 * @returns {Buffer} PNG bytes
 */
export function encodeCanvas(canvas) {
    return PNG.sync.write(canvas.toPNG());
}
