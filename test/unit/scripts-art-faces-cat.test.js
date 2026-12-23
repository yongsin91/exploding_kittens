import {describe, it, expect} from 'vitest';
import {P, colour} from '../../scripts/art/palette.js';
import {composeCard, MOTIFS} from '../../scripts/generate-art.js';
import {checkPng} from '../../scripts/check-art.js';

const CAT_CARDS = [
    {type: 'tacocat', keyColours: [4, 5, 13, 14, 24, 23, 30]},
    {type: 'cattermelon', keyColours: [15, 14, 9, 26, 23, 24]},
    {type: 'hairy_potato_cat', keyColours: [4, 31, 32, 6, 7, 20, 26]},
    {type: 'beard_cat', keyColours: [3, 31, 6, 7, 9]},
    {type: 'rainbow_cat', keyColours: [28, 29, 30, 24, 23, 19]}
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

describe('cat-card face motifs', () => {
    it.each(CAT_CARDS)('registers the $type motif with the generator', ({type}) => {
        expect(MOTIFS[type]).toBeTruthy();
        expect(typeof MOTIFS[type].draw).toBe('function');
    });

    it.each(CAT_CARDS)('generates a check-art clean 80×112 $type face', ({type}) => {
        const canvas = composeCard(type);
        const png = canvas.toPNG();
        const result = checkPng(png, P, {width: CARD_WIDTH, height: CARD_HEIGHT});

        expect(result.failures).toEqual([]);
        expect(png.width).toBe(CARD_WIDTH);
        expect(png.height).toBe(CARD_HEIGHT);
    });

    it.each(CAT_CARDS)('keeps hard alpha only on the $type face', ({type}) => {
        const canvas = composeCard(type);

        for (let i = 3; i < canvas.data.length; i += 4) {
            expect([0, 255]).toContain(canvas.data[i]);
        }
    });

    it.each(CAT_CARDS)('uses the binding $type palette key colours', ({type, keyColours}) => {
        const seen = colourSet(composeCard(type));

        keyColours.forEach((index) => {
            const {r, g, b} = colour(index);
            expect(seen.has(`${r},${g},${b}`), `palette index ${index}`).toBe(true);
        });
    });

    it('draws rainbow_cat with both purple and pink rainbow bands', () => {
        const seen = colourSet(composeCard('rainbow_cat'));

        [28, 30].forEach((index) => {
            const {r, g, b} = colour(index);
            expect(seen.has(`${r},${g},${b}`), `palette index ${index}`).toBe(true);
        });
    });

    it.each(CAT_CARDS)('keeps the $type subject inside the icon crop rows', ({type}) => {
        const canvas = composeCard(type);
        const frameColours = [colour(26), colour(12)];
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
