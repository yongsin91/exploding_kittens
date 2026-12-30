// Issue #224 — one constant display font; Silkscreen retired.
// #294 — display font is now Cascadia Mono (unambiguous digits).
//
// #207 snapped every Silkscreen numeric readout to Silkscreen's 8 px design
// grid (the vector font smudged digit strokes off-grid). #224 retires
// Silkscreen entirely: all numerals — setup player count, attack turn counter,
// nope countdown, game-over stats values and the deck count — now resolve to
// the display font (Cascadia Mono, #294). The 8 px grid was a Silkscreen constraint,
// so those grid-only assertions are gone; the #172 readable floor (>= 14 px)
// and the badge-fit/clearance assertions remain.
//
// This spec keeps the numeric-readout audit: every readout must resolve to the
// display font at a readable size, and no element in the game may resolve to
// Silkscreen any more.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn, setupControlledGame} = require('./helpers');

const DISPLAY_FONT = 'Cascadia Mono';
const RETIRED_FONT = 'Silkscreen';
const MIN_FONT_SIZE = 14;
const MIN_BADGE_CLEARANCE = 2;

/**
 * First (highest-priority) family of a computed font-family value.
 * @param {string} value - computed font-family
 * @returns {string} normalised family name
 */
function firstFamily(value) {
    return value.replace(/["']/g, '').split(',')[0].trim().toLowerCase();
}

/**
 * Every element currently rendered in the retired numeric font. Computed
 * style is read for hidden elements too, so state-gated readouts still count.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<Array<{label: string, text: string}>>}
 */
async function collectRetiredFontElements(page) {
    return page.evaluate((retired) => {
        const firstFamily = (value) =>
            value.replace(/["']/g, '').split(',')[0].trim().toLowerCase();
        const elements = [];
        document.querySelectorAll('body *').forEach((el) => {
            const style = getComputedStyle(el);
            if (firstFamily(style.fontFamily) !== retired) return;
            const className =
                typeof el.className === 'string' && el.className.trim()
                    ? `.${el.className.trim().split(/\s+/).join('.')}`
                    : '';
            const id = el.id ? `#${el.id}` : el.tagName.toLowerCase();
            elements.push({
                label: `${id}${className}`,
                text: el.textContent.trim().slice(0, 24)
            });
        });
        return elements;
    }, RETIRED_FONT.toLowerCase());
}

/**
 * Read the computed font family/size of the numeric readouts that are present.
 * @param {import('@playwright/test').Page} page
 * @param {string[]} selectors
 * @returns {Promise<Array<{label: string, fontFamily: string, fontSize: number, text: string}>>}
 */
async function readNumericElements(page, selectors) {
    return page.evaluate((wanted) => {
        const elements = [];
        for (const selector of wanted) {
            document.querySelectorAll(selector).forEach((el) => {
                const style = getComputedStyle(el);
                elements.push({
                    label: selector,
                    fontFamily: style.fontFamily,
                    fontSize: parseFloat(style.fontSize),
                    text: el.textContent.trim().slice(0, 24)
                });
            });
        }
        return elements;
    }, selectors);
}

/**
 * Assert every numeric readout resolves to the display font and stays at or
 * above the readable floor (#172/#207), keeping the #224 family pin.
 * @param {Array<{label: string, fontFamily: string, fontSize: number, text: string}>} elements
 * @param {string[]} expectedLabels - selectors that must appear in the audit
 */
function expectDisplayNumerals(elements, expectedLabels) {
    expect(elements.length).toBeGreaterThan(0);
    for (const label of expectedLabels) {
        expect(
            elements.some((element) => element.label === label),
            `expected ${label} to be part of the numeric audit`
        ).toBe(true);
    }
    for (const element of elements) {
        expect(
            firstFamily(element.fontFamily),
            `${element.label} ("${element.text}") must render in ${DISPLAY_FONT}`
        ).toBe(DISPLAY_FONT.toLowerCase());
        expect(
            element.fontSize,
            `${element.label} ("${element.text}") must stay at or above ${MIN_FONT_SIZE} px`
        ).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
    }
}

test.describe('Numeric readouts use the display font (#224)', () => {
    test('setup: the player-count readout uses the display font', async ({page}) => {
        await gotoGame(page);

        const elements = await readNumericElements(page, [
            '#player-count-display',
            '.slider-value'
        ]);
        expectDisplayNumerals(elements, ['#player-count-display', '.slider-value']);
        expect(await collectRetiredFontElements(page)).toEqual([]);
    });

    test('in-game: attack counter and nope countdown use the display font', async ({page}) => {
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

        const elements = await readNumericElements(page, [
            '.attack-turn-counter',
            '#nope-countdown',
            '#deck-count'
        ]);
        expectDisplayNumerals(elements, ['.attack-turn-counter', '#nope-countdown', '#deck-count']);
        expect(await collectRetiredFontElements(page)).toEqual([]);
    });

    test('game over: stats values use the display font', async ({page}) => {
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

        const elements = await readNumericElements(page, ['.stats-card__value', '#deck-count']);
        expectDisplayNumerals(elements, ['.stats-card__value', '#deck-count']);
        expect(await collectRetiredFontElements(page)).toEqual([]);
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
                    fontFamily: computed.fontFamily,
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
            expect(firstFamily(metrics.fontFamily)).toBe(DISPLAY_FONT.toLowerCase());
            expect(metrics.fontSize).toBeGreaterThanOrEqual(MIN_FONT_SIZE);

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
