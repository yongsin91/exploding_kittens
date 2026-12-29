// Pixel-art table background (issue #92).
// Verifies the game screen tiles the 64x64 manifest table texture at an
// integer scale with pixelated rendering, that the path comes from the asset
// manifest, and that the tile stays dark enough for the existing light text.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

const TILE_SIZE = 64;
const MIN_TEXT_CONTRAST = 4.5;

/**
 * Split a computed `background-size` into its two pixel lengths.
 * @param {string} value - Computed background-size, e.g. "128px 128px"
 * @returns {number[]} [width, height]
 */
function parseBackgroundSize(value) {
    return value
        .trim()
        .split(/\s+/)
        .map((part) => Number.parseFloat(part));
}

/**
 * Relative luminance of an sRGB colour (WCAG 2.1 definition).
 * @param {number[]} rgb - [r, g, b] channels in 0-255
 * @returns {number} Relative luminance in 0-1
 */
function relativeLuminance(rgb) {
    const linear = rgb.map((channel) => {
        const c = channel / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/**
 * WCAG contrast ratio between two relative luminances.
 * @param {number} a - Relative luminance
 * @param {number} b - Relative luminance
 * @returns {number} Contrast ratio (1-21)
 */
function contrastRatio(a, b) {
    const lighter = Math.max(a, b);
    const darker = Math.min(a, b);
    return (lighter + 0.05) / (darker + 0.05);
}

test.describe('Table background (#92)', () => {
    test('the game screen tiles the table texture at an integer scale', async ({page}) => {
        await setupControlledGame(page);

        const style = await page.locator('#game-screen').evaluate((el) => {
            const computed = getComputedStyle(el);
            return {
                backgroundImage: computed.backgroundImage,
                backgroundSize: computed.backgroundSize,
                backgroundRepeat: computed.backgroundRepeat,
                imageRendering: computed.imageRendering
            };
        });

        expect(style.backgroundImage).toContain('assets/table/felt.png');
        expect(style.backgroundRepeat).toBe('repeat');
        expect(style.imageRendering).toBe('pixelated');

        const [width, height] = parseBackgroundSize(style.backgroundSize);
        expect(width).toBeGreaterThanOrEqual(TILE_SIZE);
        expect(height).toBeGreaterThanOrEqual(TILE_SIZE);
        expect(width % TILE_SIZE).toBe(0);
        expect(height % TILE_SIZE).toBe(0);
    });

    test('the table texture path comes from the asset manifest', async ({page}) => {
        await setupControlledGame(page);

        const manifest = await page.evaluate(async () => {
            const module = await import('./js/modules/00-assets.js');
            return module.default;
        });

        expect(manifest.table).toBeTruthy();
        expect(manifest.table.width).toBe(TILE_SIZE);
        expect(manifest.table.height).toBe(TILE_SIZE);
        expect(manifest.table.src).toMatch(/^assets\/table\/[a-z]+\.png$/);

        const rendered = await page
            .locator('#game-screen')
            .evaluate((el) => getComputedStyle(el).backgroundImage);
        expect(rendered).toContain(manifest.table.src);
    });

    test('the tile stays dark enough for the light game text', async ({page}) => {
        await setupControlledGame(page);

        const sample = await page.evaluate(async () => {
            const img = new Image();
            img.src = 'assets/table/felt.png';
            await img.decode();

            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const context = canvas.getContext('2d');
            context.drawImage(img, 0, 0);
            const {data} = context.getImageData(0, 0, canvas.width, canvas.height);

            const toLinear = (channel) => {
                const c = channel / 255;
                return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
            };
            let lightest = 0;
            for (let i = 0; i < data.length; i += 4) {
                const luminance =
                    0.2126 * toLinear(data[i]) +
                    0.7152 * toLinear(data[i + 1]) +
                    0.0722 * toLinear(data[i + 2]);
                if (luminance > lightest) lightest = luminance;
            }

            const text = getComputedStyle(document.querySelector('#game-screen')).color;
            const channels = text.match(/\d+/g).map(Number);
            return {lightest, text: channels.slice(0, 3)};
        });

        expect(sample.lightest).toBeLessThan(0.1);
        expect(
            contrastRatio(relativeLuminance(sample.text), sample.lightest)
        ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    });
});
