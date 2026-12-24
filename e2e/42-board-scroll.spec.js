// Issue #218 — the middle board region must scroll on a phone once a large
// hand squeezes it, so the draw/discard piles stay reachable. The header and
// the hand/action footer stay pinned; the log drawer (fixed) must not steal the
// region's scroll gestures while closed.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

// 12 cards: more than a phone can show at once, so the hand wraps several rows.
const LARGE_HAND = [
    'skip',
    'attack',
    'favor',
    'shuffle',
    'see_the_future',
    'nope',
    'defuse',
    'tacocat',
    'cattermelon',
    'hairy_potato_cat',
    'beard_cat',
    'rainbow_cat'
];

/**
 * Read the board scroll container's geometry.
 * @param {import('@playwright/test').Page} page
 */
async function boardMetrics(page) {
    return page.evaluate(() => {
        const board = document.querySelector('.game-board');
        const style = getComputedStyle(board);
        return {
            overflowY: style.overflowY,
            clientHeight: board.clientHeight,
            scrollHeight: board.scrollHeight,
            scrollTop: board.scrollTop
        };
    });
}

test.describe('Board region scrolls on a phone (#218)', () => {
    test.use({viewport: {width: 360, height: 740}});

    test('a large hand leaves the table piles reachable by scrolling the board', async ({page}) => {
        await setupControlledGame(page, {handCards: LARGE_HAND, playerCount: 3});

        const board = page.locator('.game-board');
        const drawZone = page.locator('.table-zone--draw');
        const discardZone = page.locator('.table-zone--discard');

        // The board is the scroll container and the large hand overflows it.
        await expect.poll(async () => (await boardMetrics(page)).overflowY).toMatch(/auto|scroll/);
        const initial = await boardMetrics(page);
        expect(initial.scrollHeight).toBeGreaterThan(initial.clientHeight);

        // At the top of the region the start of the piles is reachable.
        await board.evaluate((el) => {
            el.scrollTop = 0;
        });
        const boardBox = await board.boundingBox();
        for (const zone of [drawZone, discardZone]) {
            const box = await zone.boundingBox();
            expect(box.y).toBeGreaterThanOrEqual(boardBox.y - 1);
        }

        // Scrolling to the end brings the bottom of both piles into the region.
        await board.evaluate((el) => {
            el.scrollTop = el.scrollHeight;
        });
        expect((await boardMetrics(page)).scrollTop).toBeGreaterThan(0);
        const scrolledBoardBox = await board.boundingBox();
        for (const zone of [drawZone, discardZone]) {
            const box = await zone.boundingBox();
            expect(box.y + box.height).toBeLessThanOrEqual(
                scrolledBoardBox.y + scrolledBoardBox.height + 1
            );
        }

        // Header and hand/action footer stay pinned to the viewport.
        const header = await page.locator('.game-header').boundingBox();
        const footer = await page.locator('.game-footer').boundingBox();
        expect(header.y).toBeGreaterThanOrEqual(-1);
        expect(footer.y + footer.height).toBeLessThanOrEqual(741);
        await expect(page.locator('#draw-btn')).toBeVisible();
    });

    test('the closed log drawer does not intercept the board scroll', async ({page}) => {
        await setupControlledGame(page, {handCards: LARGE_HAND, playerCount: 3});

        const board = page.locator('.game-board');
        const metrics = await boardMetrics(page);
        expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);

        const box = await board.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.wheel(0, 400);
        await expect.poll(async () => (await boardMetrics(page)).scrollTop).toBeGreaterThan(0);

        // The drawer is offscreen and non-interactive while closed.
        const intercepts = await page.evaluate(() => {
            const log = document.getElementById('action-log');
            const board = document.querySelector('.game-board');
            const rect = board.getBoundingClientRect();
            const topmost = document.elementFromPoint(
                rect.left + rect.width / 2,
                rect.top + rect.height / 2
            );
            return {
                pointerEvents: getComputedStyle(log).pointerEvents,
                topmostIsLog: log.contains(topmost)
            };
        });
        expect(intercepts.pointerEvents).toBe('none');
        expect(intercepts.topmostIsLog).toBe(false);
    });

    test('effect overlays follow their anchor while the board is scrolled', async ({page}) => {
        await setupControlledGame(page, {handCards: LARGE_HAND, playerCount: 3});

        const board = page.locator('.game-board');
        await board.evaluate((el) => {
            el.scrollTop = el.scrollHeight;
        });

        const centers = await page.evaluate(() => {
            const pile = document.querySelector('.table-zone--draw .deck-pile');
            const effect = window.UIRenderer.playEffect('draw', pile);
            const pileRect = pile.getBoundingClientRect();
            const effectRect = effect.getBoundingClientRect();
            return {
                pile: {
                    x: pileRect.left + pileRect.width / 2,
                    y: pileRect.top + pileRect.height / 2
                },
                effect: {
                    x: effectRect.left + effectRect.width / 2,
                    y: effectRect.top + effectRect.height / 2
                }
            };
        });
        expect(Math.abs(centers.effect.x - centers.pile.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(centers.effect.y - centers.pile.y)).toBeLessThanOrEqual(1);
    });
});

test.describe('Board region stays static on desktop when content fits (#218)', () => {
    test('no scrollbar appears in the board region', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'defuse'], playerCount: 2});

        const board = page.locator('.game-board');
        const metrics = await boardMetrics(page);
        expect(metrics.overflowY).toMatch(/auto|scroll/);
        expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);

        // Wheel over the region must not move it when everything fits.
        const box = await board.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.wheel(0, 400);
        await page.waitForTimeout(200);
        expect((await boardMetrics(page)).scrollTop).toBe(0);

        await expect(page.locator('.table-zone--draw')).toBeVisible();
        await expect(page.locator('.table-zone--discard')).toBeVisible();
    });
});
