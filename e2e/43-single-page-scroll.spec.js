// Issue #220 — supersedes the #218 inner-board-scroll design. There must be
// exactly one scroll: the browser's. A large hand makes the document taller and
// scrolling the page reveals the centre table; the board itself never scrolls.
// Screen switching (setup/game/game-over) stays one page per state.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, setupControlledGame} = require('./helpers');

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
 * Read document + board geometry for the single-scroll assertions.
 * @param {import('@playwright/test').Page} page
 */
async function scrollMetrics(page) {
    return page.evaluate(() => {
        const board = document.querySelector('.game-board');
        const boardStyle = getComputedStyle(board);
        const activeScreen = document.querySelector('.screen--active');
        return {
            scrollY: window.scrollY,
            innerHeight: window.innerHeight,
            docScrollHeight: document.documentElement.scrollHeight,
            bodyScrollHeight: document.body.scrollHeight,
            boardOverflowY: boardStyle.overflowY,
            boardClientHeight: board.clientHeight,
            boardScrollHeight: board.scrollHeight,
            activeScreenPosition: activeScreen ? getComputedStyle(activeScreen).position : null
        };
    });
}

/**
 * Scroll the document to an absolute offset with smooth scrolling disabled.
 * @param {import('@playwright/test').Page} page
 * @param {number} top
 */
async function scrollDocumentTo(page, top) {
    await page.evaluate((offset) => {
        document.documentElement.style.scrollBehavior = 'auto';
        window.scrollTo(0, offset);
    }, top);
}

/**
 * Document-space top of an element (viewport top + current document scroll).
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 */
async function documentTop(page, selector) {
    return page.evaluate((sel) => {
        const el = document.querySelector(sel);
        return el.getBoundingClientRect().top + window.scrollY;
    }, selector);
}

test.describe('Single browser-level scroll on a phone (#220)', () => {
    test.use({viewport: {width: 360, height: 740}});

    test('the document scrolls and the board has no scroll of its own', async ({page}) => {
        await setupControlledGame(page, {handCards: LARGE_HAND, playerCount: 3});

        const initial = await scrollMetrics(page);

        // The page itself is taller than the viewport (the large hand grew it)…
        expect(initial.docScrollHeight).toBeGreaterThan(initial.innerHeight);
        // …and the active screen is in normal flow, not absolutely positioned.
        expect(initial.activeScreenPosition).not.toBe('absolute');

        // The board is NOT a scroll container: no inner scrollbar, no overflow.
        expect(initial.boardOverflowY).not.toMatch(/auto|scroll/);
        expect(initial.boardScrollHeight).toBeLessThanOrEqual(initial.boardClientHeight + 1);

        // window.scrollBy moves the document.
        await page.evaluate(() => window.scrollBy(0, 300));
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

        // Piles keep their document position and enter the viewport by scrolling.
        await scrollDocumentTo(page, 0);
        const drawDocTop = await documentTop(page, '.table-zone--draw');
        const discardDocTop = await documentTop(page, '.table-zone--discard');

        await scrollDocumentTo(page, Math.max(0, Math.min(drawDocTop, discardDocTop) - 80));
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

        for (const selector of ['.table-zone--draw', '.table-zone--discard']) {
            const box = await page.locator(selector).boundingBox();
            expect(box.y).toBeGreaterThanOrEqual(-1);
            expect(box.y + box.height).toBeLessThanOrEqual(initial.innerHeight + 1);
        }

        // The piles scroll with the page (their document offsets are stable).
        const drawTopAfter = await documentTop(page, '.table-zone--draw');
        expect(Math.abs(drawTopAfter - drawDocTop)).toBeLessThanOrEqual(1);
    });

    test('wheel gestures over the board scroll the page, not the board', async ({page}) => {
        await setupControlledGame(page, {handCards: LARGE_HAND, playerCount: 3});

        const boardBox = await page.locator('.game-board').boundingBox();
        const before = await scrollMetrics(page);
        expect(before.boardScrollHeight).toBeLessThanOrEqual(before.boardClientHeight + 1);

        await page.mouse.move(boardBox.x + boardBox.width / 2, boardBox.y + boardBox.height / 2);
        await page.mouse.wheel(0, 500);

        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
        expect((await scrollMetrics(page)).scrollY).toBeGreaterThan(0);

        // The closed log drawer remains offscreen and non-interactive.
        const intercepts = await page.evaluate(() => {
            const log = document.getElementById('action-log');
            return {
                pointerEvents: getComputedStyle(log).pointerEvents,
                position: getComputedStyle(log).position
            };
        });
        expect(intercepts.pointerEvents).toBe('none');
        expect(intercepts.position).toBe('fixed');
    });

    test('effect overlays scroll naturally with the page', async ({page}) => {
        await setupControlledGame(page, {handCards: LARGE_HAND, playerCount: 3});

        await scrollDocumentTo(page, 250);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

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

    test('setup → game → game-over each render as one page', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'defuse'], playerCount: 2});

        const game = await scrollMetrics(page);
        expect(game.activeScreenPosition).not.toBe('absolute');
        // Only the active screen contributes; screens never stack in the flow.
        expect(game.docScrollHeight).toBeLessThanOrEqual(game.innerHeight * 2);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.players.forEach(function (p) {
                    if (!p.isHuman) p.isAlive = false;
                });
                state.gamePhase = 'game-over';
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator('#game-over-screen')).toHaveClass(/screen--active/);
        await scrollDocumentTo(page, 0);

        const over = await page.evaluate(() => ({
            activeScreens: document.querySelectorAll('.screen--active').length,
            gameScreenActive: document
                .getElementById('game-screen')
                .classList.contains('screen--active'),
            position: getComputedStyle(document.getElementById('game-over-screen')).position,
            docScrollHeight: document.documentElement.scrollHeight,
            innerHeight: window.innerHeight
        }));
        expect(over.activeScreens).toBe(1);
        expect(over.gameScreenActive).toBe(false);
        expect(over.position).not.toBe('absolute');
        expect(over.docScrollHeight).toBeLessThanOrEqual(over.innerHeight * 2);

        // The game-over controls are reachable by scrolling the document.
        await scrollDocumentTo(page, over.docScrollHeight);
        const playAgain = await page.locator('#play-again-btn').boundingBox();
        expect(playAgain.y + playAgain.height).toBeLessThanOrEqual(over.innerHeight + 1);
    });
});

test.describe('Desktop stays unscrolled when content fits (#220)', () => {
    test('no page scrollbar and no board scrollbar', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'defuse'], playerCount: 2});

        const metrics = await scrollMetrics(page);
        expect(metrics.docScrollHeight).toBeLessThanOrEqual(metrics.innerHeight + 1);
        expect(metrics.bodyScrollHeight).toBeLessThanOrEqual(metrics.innerHeight + 1);
        expect(metrics.boardOverflowY).not.toMatch(/auto|scroll/);
        expect(metrics.boardScrollHeight).toBeLessThanOrEqual(metrics.boardClientHeight + 1);
        expect(metrics.activeScreenPosition).not.toBe('absolute');

        await page.evaluate(() => window.scrollBy(0, 500));
        await page.waitForTimeout(200);
        expect(await page.evaluate(() => window.scrollY)).toBe(0);

        await expect(page.locator('.table-zone--draw')).toBeVisible();
        await expect(page.locator('.table-zone--discard')).toBeVisible();
    });
});

test.describe('Screen switches start at the top (#201 scroll-offset quirk)', () => {
    test.use({viewport: {width: 360, height: 400}});

    test('starting a game from a scrolled setup page shows the game header', async ({page}) => {
        await gotoGame(page);
        await scrollDocumentTo(page, 100000);
        expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

        await startGame(page, {playerCount: 2, gameMode: 'ai'});

        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
        const header = await page.locator('.game-header').boundingBox();
        expect(header.y).toBeGreaterThanOrEqual(-1);
    });

    test('game over from a scrolled game starts at the top', async ({page}) => {
        await setupControlledGame(page, {handCards: LARGE_HAND, playerCount: 3});

        await scrollDocumentTo(page, 100000);
        expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.players.forEach(function (p) {
                    if (!p.isHuman) p.isAlive = false;
                });
                state.gamePhase = 'game-over';
            });
            window.UIRenderer.forceRender();
        });

        await expect(page.locator('#game-over-screen')).toHaveClass(/screen--active/);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
        const title = await page.locator('.game-over-title').boundingBox();
        expect(title.y).toBeGreaterThanOrEqual(-1);
    });
});
