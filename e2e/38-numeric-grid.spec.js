// Issue #207 — Silkscreen is a vector font drawn on an 8 px design grid. It
// renders crisp at grid multiples (8, 16, 24, ...) but anti-aliases digit
// strokes together ("4" binds, "2"/"5"/"8" smudge) at off-grid sizes. #205
// applied --font-numeric at 14 px (--font-size-sm) on the deck badge and left
// the other numeric readouts at 20 px, so this spec pins the mechanical rule:
// every element rendered in Silkscreen must use an 8 px multiple and stay at
// or above the #172 readable floor (14 px; the implementation now starts at
// 16 px). It also keeps the #172/#205 badge-fit requirement for a real
// two-digit count at 360 px.
//
// Issue #213 moved the deck badge to the display font (Pixelify Sans), so it is
// no longer part of the Silkscreen audit; the badge-fit checks below still
// apply to the 16 px badge size.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn, setupControlledGame} = require('./helpers');

const GRID = 8;
const MIN_FONT_SIZE = 14;
const MIN_BADGE_CLEARANCE = 2;

/**
 * Collect every element currently rendered in the numeric font (Silkscreen).
 * Computed style is read for hidden elements too, so state-gated readouts that
 * already exist in the DOM are still audited.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<Array<{label: string, fontSize: number, text: string}>>}
 */
async function collectNumericElements(page) {
    return page.evaluate(() => {
        const firstFamily = (value) =>
            value.replace(/["']/g, '').split(',')[0].trim().toLowerCase();
        const elements = [];
        document.querySelectorAll('body *').forEach((el) => {
            const style = getComputedStyle(el);
            if (firstFamily(style.fontFamily) !== 'silkscreen') return;
            const className =
                typeof el.className === 'string' && el.className.trim()
                    ? `.${el.className.trim().split(/\s+/).join('.')}`
                    : '';
            const id = el.id ? `#${el.id}` : el.tagName.toLowerCase();
            elements.push({
                label: `${id}${className}`,
                fontSize: parseFloat(style.fontSize),
                text: el.textContent.trim().slice(0, 24)
            });
        });
        return elements;
    });
}

/**
 * Assert every numeric-font element sits on the Silkscreen 8 px grid and is
 * still readable (>= 14 px).
 * @param {Array<{label: string, fontSize: number, text: string}>} elements
 * @param {string[]} expectedLabels - selectors that must appear in the audit
 */
function expectNumericGrid(elements, expectedLabels) {
    expect(elements.length).toBeGreaterThan(0);
    for (const label of expectedLabels) {
        expect(
            elements.some((element) => element.label.includes(label)),
            `expected ${label} to render in Silkscreen`
        ).toBe(true);
    }
    for (const element of elements) {
        expect(
            element.fontSize,
            `${element.label} ("${element.text}") must be on the ${GRID} px Silkscreen grid`
        ).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
        expect(
            element.fontSize % GRID,
            `${element.label} ("${element.text}") is ${element.fontSize} px, off the ${GRID} px grid`
        ).toBe(0);
    }
}

test.describe('Silkscreen numerals sit on the 8 px grid (#207)', () => {
    test('setup: the player-count readout uses a grid size', async ({page}) => {
        await gotoGame(page);

        const elements = await collectNumericElements(page);
        expectNumericGrid(elements, ['#player-count-display']);
        expect(elements.some((element) => element.label.includes('.slider-value'))).toBe(true);
    });

    test('in-game: attack counter and nope countdown use grid sizes', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.attackTurnsRemaining = 2;
            });
            window.UIRenderer.forceRender();
        });
        await expect(page.locator('#attack-turn-counter')).toBeVisible();

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.activeModal = 'nope-modal';
                state.modalData = {
                    nopeCountdown: 3,
                    nopeStack: [],
                    pendingAction: {description: 'Played Skip'},
                    eligiblePlayers: []
                };
            });
            window.UIRenderer.forceRender();
        });
        await expect(page.locator('#nope-countdown')).toBeVisible();

        const elements = await collectNumericElements(page);
        expectNumericGrid(elements, ['.attack-turn-counter', '#nope-countdown']);
    });

    test('game over: stats values use a grid size', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.players.forEach((player) => {
                    if (!player.isHuman) player.isAlive = false;
                });
                state.gamePhase = 'game-over';
            });
            window.UIRenderer.forceRender();
        });
        await expect(page.locator('#game-over-screen')).toHaveClass(/screen--active/);
        await expect(page.locator('#stats-container .stats-card__value').first()).toBeVisible();

        const elements = await collectNumericElements(page);
        expectNumericGrid(elements, ['.stats-card__value', '#player-count-display']);
    });

    test.describe('360 px phone viewport', () => {
        test.use({viewport: {width: 360, height: 740}});

        test('360 px: a two-digit deck count clears the badge rim by 2 px', async ({page}) => {
            await gotoGame(page);
            await startGame(page, {playerCount: 3});
            await waitForHumanTurn(page);

            const badge = page.locator('#deck-count');
            await expect(badge).toBeVisible();

            const metrics = await badge.evaluate((el) => {
                const computed = getComputedStyle(el);
                const range = document.createRange();
                range.selectNodeContents(el);
                const textRect = range.getBoundingClientRect();
                const rect = el.getBoundingClientRect();
                return {
                    fontSize: parseFloat(computed.fontSize),
                    text: el.textContent.trim(),
                    textWidth: textRect.width,
                    textHeight: textRect.height,
                    boxWidth: rect.width,
                    boxHeight: rect.height,
                    scrollWidth: el.scrollWidth,
                    clientWidth: el.clientWidth,
                    scrollHeight: el.scrollHeight,
                    clientHeight: el.clientHeight
                };
            });

            expect(metrics.text).toMatch(/^\d{2}$/);
            expect(Number(metrics.text)).toBeGreaterThan(20);
            expect(metrics.fontSize).toBeGreaterThanOrEqual(14);
            expect(metrics.fontSize % GRID).toBe(0);

            const horizontalClearance = (metrics.boxWidth - metrics.textWidth) / 2;
            const verticalClearance = (metrics.boxHeight - metrics.textHeight) / 2;
            expect(
                horizontalClearance,
                `two-digit count "${metrics.text}" needs >= ${MIN_BADGE_CLEARANCE} px clearance each side`
            ).toBeGreaterThanOrEqual(MIN_BADGE_CLEARANCE);
            expect(verticalClearance).toBeGreaterThanOrEqual(MIN_BADGE_CLEARANCE);
            expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
            expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight);
        });
    });
});
