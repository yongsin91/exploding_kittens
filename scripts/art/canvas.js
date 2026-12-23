import {PNG} from 'pngjs';
import {colour as paletteColour, OUTLINE} from './palette.js';

/**
 * Resolve a one-based palette index, RGB array or RGB object into an RGB object.
 * @param {number|number[]|{r: number, g: number, b: number}} colour - Colour reference
 * @returns {{r: number, g: number, b: number}} Resolved colour
 */
function resolveColour(colour) {
    if (typeof colour === 'number') {
        return paletteColour(colour);
    }

    if (Array.isArray(colour)) {
        return {r: colour[0], g: colour[1], b: colour[2]};
    }

    if (colour && typeof colour === 'object') {
        return colour;
    }

    throw new Error('colour must be a palette index or an RGB value');
}

/**
 * Pixel canvas over a raw RGBA buffer with hard alpha.
 */
export class PixelCanvas {
    /**
     * @param {number} [width] - Canvas width in pixels
     * @param {number} [height] - Canvas height in pixels
     */
    constructor(width = 80, height = 112) {
        this.width = width;
        this.height = height;
        this.data = Buffer.alloc(width * height * 4, 0);
    }

    /**
     * @param {number} x - Pixel column
     * @param {number} y - Pixel row
     * @returns {boolean} Whether the coordinate is inside the canvas
     */
    inBounds(x, y) {
        return x >= 0 && y >= 0 && x < this.width && y < this.height;
    }

    /**
     * Read an RGBA pixel; out-of-bounds reads are transparent.
     * @param {number} x - Pixel column
     * @param {number} y - Pixel row
     * @returns {{r: number, g: number, b: number, a: number}} Pixel value
     */
    get(x, y) {
        if (!this.inBounds(x, y)) {
            return {r: 0, g: 0, b: 0, a: 0};
        }

        const index = (y * this.width + x) * 4;

        return {
            r: this.data[index],
            g: this.data[index + 1],
            b: this.data[index + 2],
            a: this.data[index + 3]
        };
    }

    /**
     * Write a single pixel with hard alpha.
     * @param {number} x - Pixel column
     * @param {number} y - Pixel row
     * @param {number|number[]|{r: number, g: number, b: number}} colour - Colour reference
     * @param {number} [alpha] - Alpha, clamped to 0 or 255
     */
    px(x, y, colour, alpha = 255) {
        if (!this.inBounds(x, y)) {
            return;
        }

        const index = (y * this.width + x) * 4;
        const opaque = alpha >= 128;
        const rgb = opaque ? resolveColour(colour) : {r: 0, g: 0, b: 0};

        this.data[index] = rgb.r;
        this.data[index + 1] = rgb.g;
        this.data[index + 2] = rgb.b;
        this.data[index + 3] = opaque ? 255 : 0;
    }

    /**
     * Draw a horizontal line.
     * @param {number} x0 - Start column
     * @param {number} x1 - End column
     * @param {number} y - Row
     * @param {number|number[]|{r: number, g: number, b: number}} colour - Colour reference
     */
    hline(x0, x1, y, colour) {
        const start = Math.min(x0, x1);
        const end = Math.max(x0, x1);

        for (let x = start; x <= end; x += 1) {
            this.px(x, y, colour);
        }
    }

    /**
     * Draw a vertical line.
     * @param {number} x - Column
     * @param {number} y0 - Start row
     * @param {number} y1 - End row
     * @param {number|number[]|{r: number, g: number, b: number}} colour - Colour reference
     */
    vline(x, y0, y1, colour) {
        const start = Math.min(y0, y1);
        const end = Math.max(y0, y1);

        for (let y = start; y <= end; y += 1) {
            this.px(x, y, colour);
        }
    }

    /**
     * Draw an unfilled rectangle.
     * @param {number} x0 - Left column
     * @param {number} y0 - Top row
     * @param {number} x1 - Right column
     * @param {number} y1 - Bottom row
     * @param {number|number[]|{r: number, g: number, b: number}} colour - Colour reference
     */
    rect(x0, y0, x1, y1, colour) {
        const left = Math.min(x0, x1);
        const right = Math.max(x0, x1);
        const top = Math.min(y0, y1);
        const bottom = Math.max(y0, y1);

        this.hline(left, right, top, colour);
        this.hline(left, right, bottom, colour);
        this.vline(left, top, bottom, colour);
        this.vline(right, top, bottom, colour);
    }

    /**
     * Draw a filled rectangle.
     * @param {number} x0 - Left column
     * @param {number} y0 - Top row
     * @param {number} x1 - Right column
     * @param {number} y1 - Bottom row
     * @param {number|number[]|{r: number, g: number, b: number}} colour - Colour reference
     */
    filledRect(x0, y0, x1, y1, colour) {
        const left = Math.min(x0, x1);
        const right = Math.max(x0, x1);
        const top = Math.min(y0, y1);
        const bottom = Math.max(y0, y1);

        for (let y = top; y <= bottom; y += 1) {
            this.hline(left, right, y, colour);
        }
    }

    /**
     * Draw a Bresenham line.
     * @param {number} x0 - Start column
     * @param {number} y0 - Start row
     * @param {number} x1 - End column
     * @param {number} y1 - End row
     * @param {number|number[]|{r: number, g: number, b: number}} colour - Colour reference
     */
    line(x0, y0, x1, y1, colour) {
        let x = x0;
        let y = y0;
        const dx = Math.abs(x1 - x0);
        const dy = -Math.abs(y1 - y0);
        const stepX = x0 < x1 ? 1 : -1;
        const stepY = y0 < y1 ? 1 : -1;
        let error = dx + dy;

        this.px(x, y, colour);
        while (x !== x1 || y !== y1) {
            const doubled = 2 * error;
            if (doubled >= dy) {
                error += dy;
                x += stepX;
            }
            if (doubled <= dx) {
                error += dx;
                y += stepY;
            }

            this.px(x, y, colour);
        }
    }

    /**
     * Draw a filled disc using midpoint symmetry rows.
     * @param {number} cx - Centre column
     * @param {number} cy - Centre row
     * @param {number} radius - Radius in pixels
     * @param {number|number[]|{r: number, g: number, b: number}} colour - Colour reference
     */
    disc(cx, cy, radius, colour) {
        for (let dy = -radius; dy <= radius; dy += 1) {
            const span = Math.floor(Math.sqrt(Math.max(0, radius * radius - dy * dy)));
            this.hline(cx - span, cx + span, cy + dy, colour);
        }
    }

    /**
     * Draw a one-pixel midpoint circle outline.
     * @param {number} cx - Centre column
     * @param {number} cy - Centre row
     * @param {number} radius - Radius in pixels
     * @param {number|number[]|{r: number, g: number, b: number}} colour - Colour reference
     */
    circle(cx, cy, radius, colour) {
        let x = radius;
        let y = 0;
        let error = 1 - radius;

        while (x >= y) {
            this.px(cx + x, cy + y, colour);
            this.px(cx + y, cy + x, colour);
            this.px(cx - y, cy + x, colour);
            this.px(cx - x, cy + y, colour);
            this.px(cx - x, cy - y, colour);
            this.px(cx - y, cy - x, colour);
            this.px(cx + y, cy - x, colour);
            this.px(cx + x, cy - y, colour);

            y += 1;
            if (error < 0) {
                error += 2 * y + 1;
            } else {
                x -= 1;
                error += 2 * (y - x) + 1;
            }
        }
    }

    /**
     * Fill a rectangle with a 50 % checkerboard between two colours.
     * @param {number} x0 - Left column
     * @param {number} y0 - Top row
     * @param {number} x1 - Right column
     * @param {number} y1 - Bottom row
     * @param {number|number[]|{r: number, g: number, b: number}} colourA - Even pixel colour
     * @param {number|number[]|{r: number, g: number, b: number}} colourB - Odd pixel colour
     */
    dither(x0, y0, x1, y1, colourA, colourB) {
        const left = Math.min(x0, x1);
        const right = Math.max(x0, x1);
        const top = Math.min(y0, y1);
        const bottom = Math.max(y0, y1);

        for (let y = top; y <= bottom; y += 1) {
            for (let x = left; x <= right; x += 1) {
                this.px(x, y, (x + y) % 2 === 0 ? colourA : colourB);
            }
        }
    }

    /**
     * Draw a one-pixel inner silhouette outline around opaque forms.
     * @param {number|number[]|{r: number, g: number, b: number}} [colour] - Outline colour
     */
    outline(colour = OUTLINE) {
        const source = Buffer.from(this.data);
        const alphaAt = (x, y) => {
            if (!this.inBounds(x, y)) {
                return 0;
            }

            return source[(y * this.width + x) * 4 + 3];
        };

        for (let y = 0; y < this.height; y += 1) {
            for (let x = 0; x < this.width; x += 1) {
                if (alphaAt(x, y) === 0) {
                    continue;
                }

                const touchesEmpty =
                    alphaAt(x - 1, y) === 0 ||
                    alphaAt(x + 1, y) === 0 ||
                    alphaAt(x, y - 1) === 0 ||
                    alphaAt(x, y + 1) === 0;

                if (touchesEmpty) {
                    this.px(x, y, colour);
                }
            }
        }
    }

    /**
     * Encode the canvas as a pngjs PNG with hard alpha.
     * @returns {PNG} Encoded PNG object
     */
    toPNG() {
        const png = new PNG({width: this.width, height: this.height});
        this.data.copy(png.data);

        for (let i = 3; i < png.data.length; i += 4) {
            png.data[i] = png.data[i] >= 128 ? 255 : 0;
        }

        return png;
    }
}
