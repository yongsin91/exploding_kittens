import {describe, it, expect} from 'vitest';
import {P, colour} from '../../scripts/art/palette.js';
import {composeCard, MOTIFS} from '../../scripts/generate-art.js';
import {checkPng} from '../../scripts/check-art.js';

const ACTION_CARDS = [
    {type: 'exploding_kitten', keyColours: [9, 11]},
    {type: 'defuse', keyColours: [14, 11]},
    {type: 'nope', keyColours: [27]},
    {type: 'attack', keyColours: [9, 10]},
    {type: 'skip', keyColours: [11, 10]},
    {type: 'favor', keyColours: [30, 12]},
    {type: 'shuffle', keyColours: [20, 21]},
    {type: 'see_the_future', keyColours: [18, 19]}
];

const CARD_WIDTH = 80;
const CARD_HEIGHT = 112;

function colourSet(canvas) {
    const seen = new Set();

    for (let i = 0; i < canvas.data.length; i += 4) {
        if (canvas.data[i + 3] === 0) {
            continue;
        }

        seen.add(`${canvas.data[i]},${canvas.data[i + 1]},${canvas.data[i + 2]}`);
    }

    return seen;
}

describe('action-card face motifs', () => {
    it.each(ACTION_CARDS)('registers the $type motif with the generator', ({type}) => {
        expect(MOTIFS[type]).toBeTruthy();
        expect(typeof MOTIFS[type].draw).toBe('function');
    });

    it.each(ACTION_CARDS)('generates a check-art clean 80×112 $type face', ({type}) => {
        const canvas = composeCard(type);
        const png = canvas.toPNG();
        const result = checkPng(png, P, {width: CARD_WIDTH, height: CARD_HEIGHT});

        expect(result.failures).toEqual([]);
        expect(png.width).toBe(CARD_WIDTH);
        expect(png.height).toBe(CARD_HEIGHT);
    });

    it.each(ACTION_CARDS)('keeps hard alpha only on the $type face', ({type}) => {
        const canvas = composeCard(type);

        for (let i = 3; i < canvas.data.length; i += 4) {
            expect([0, 255]).toContain(canvas.data[i]);
        }
    });

    it.each(ACTION_CARDS)('uses the binding $type palette key colours', ({type, keyColours}) => {
        const seen = colourSet(composeCard(type));

        keyColours.forEach((index) => {
            const {r, g, b} = colour(index);
            expect(seen.has(`${r},${g},${b}`), `palette index ${index}`).toBe(true);
        });
    });

    it.each(ACTION_CARDS)('keeps the $type subject inside the icon crop rows', ({type}) => {
        const canvas = composeCard(type);
        const frameColours = [colour(26), colour(12), colour(27)];
        let subjectTop = CARD_HEIGHT;
        let subjectBottom = -1;
        let subjectLeft = CARD_WIDTH;
        let subjectRight = -1;

        for (let y = 6; y < 90; y += 1) {
            for (let x = 6; x < CARD_WIDTH - 6; x += 1) {
                const pixel = canvas.get(x, y);
                const isFrame = frameColours.some(
                    (entry) => entry.r === pixel.r && entry.g === pixel.g && entry.b === pixel.b
                );

                if (pixel.a === 255 && !isFrame) {
                    subjectTop = Math.min(subjectTop, y);
                    subjectBottom = Math.max(subjectBottom, y);
                    subjectLeft = Math.min(subjectLeft, x);
                    subjectRight = Math.max(subjectRight, x);
                }
            }
        }

        expect(subjectBottom).toBeLessThan(90);
        expect(subjectRight - subjectLeft + 1).toBeGreaterThanOrEqual(44);
        expect(subjectBottom - subjectTop + 1).toBeGreaterThanOrEqual(44);
    });
});
