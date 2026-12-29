// Issue #222 — constant pixel font.
//
// The graphics plan's typography rule was: display font for headings/labels,
// body sans for descriptions and long-form text (#168 deliberately left those
// on the body font). The owner superseded that rule: in-game text is a single
// constant font — --font-display (Pixelify Sans) everywhere the player reads.
//
// Reported case: the "Build a Combo" modal description rendered in the system
// sans. This spec pins the swept surfaces:
//   - .modal-description (driven through a real combo-selection path)
//   - .log-entry (log drawer opened with the real toggle)
//   - setup form controls (input / select / textarea via --font-family)
//   - body itself, so nothing player-visible can silently fall back to sans
// and re-checks that the numeric readouts follow the same constant font (#224:
// Silkscreen retired; every numeral resolves to the display font).

const {test, expect} = require('@playwright/test');
const {gotoGame, setupControlledGame} = require('./helpers');

const DISPLAY_FONT = 'Pixelify Sans';
const RETIRED_FONT = 'Silkscreen';

/**
 * First (highest-priority) family of an element's computed font-family.
 * @param {string} value - computed font-family
 * @returns {string} normalised family name
 */
function firstFamily(value) {
    return value.replace(/["']/g, '').split(',')[0].trim().toLowerCase();
}

/**
 * Computed font-family of the first element matching the selector.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 * @returns {Promise<string>}
 */
async function computedFontFamily(page, selector) {
    return page
        .locator(selector)
        .first()
        .evaluate((el) => getComputedStyle(el).fontFamily);
}

/**
 * Assert an element's text resolves to the pixel display font first.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 */
async function expectDisplayFont(page, selector) {
    await expect.poll(() => computedFontFamily(page, selector)).toContain(DISPLAY_FONT);
    expect(firstFamily(await computedFontFamily(page, selector))).toBe(DISPLAY_FONT.toLowerCase());
}

/**
 * Open the combo modal through the real card-click path (two matching cats).
 * @param {import('@playwright/test').Page} page
 */
async function openComboModal(page) {
    await setupControlledGame(page, {
        handCards: ['tacocat', 'tacocat', 'defuse', 'skip', 'nope'],
        deckCards: ['skip', 'attack', 'favor', 'shuffle']
    });

    // Clicking a cat with a matching pair in hand opens the combo builder.
    await page.locator('#player-hand .card[data-card-type="tacocat"]').first().click();
    await expect(page.locator('#combo-modal')).toHaveClass(/modal--active/);
    await expect(page.locator('#combo-card-selector .card').first()).toBeVisible();
}

test.describe('Constant pixel font (issue #222)', () => {
    test('combo modal "Build a Combo" description uses the display font', async ({page}) => {
        await openComboModal(page);

        const description = page.locator('#combo-modal .modal-description');
        await expect(description).toBeVisible();
        // The reported case: the "Build a Combo" modal's description copy.
        await expect(page.locator('#combo-modal .modal-title')).toContainText('Build a Combo');
        await expect(description).toContainText('form a combo:');

        await expectDisplayFont(page, '#combo-modal .modal-description');
    });

    test('action-log entries use the display font once the drawer is open', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['tacocat', 'tacocat', 'defuse', 'skip', 'nope'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle']
        });

        // Guarantee at least one readable log entry, then open the drawer the
        // way a player does.
        await page.evaluate(() => {
            window.GameState.logAction({
                type: 'test',
                description: 'Pixelify Sans log entry',
                playerName: 'TestPlayer'
            });
            window.UIRenderer.forceRender();
        });
        await page.locator('#log-toggle').click();
        await expect(page.locator('#action-log')).toHaveClass(/action-log--open/);

        const entry = page.locator('#action-log .log-entry').last();
        await expect(entry).toBeVisible();
        await expect(entry).toContainText('Pixelify Sans log entry');

        await expectDisplayFont(page, '#action-log .log-entry');
    });

    test('setup screen form controls use the display font', async ({page}) => {
        await gotoGame(page);
        await expect(page.locator('#setup-screen')).toHaveClass(/screen--active/);

        // Select (AI difficulty), text input (player name) and the label above
        // them all read as game text.
        await expectDisplayFont(page, '#ai-difficulty');
        await expectDisplayFont(page, '.player-input-group input');
        await expectDisplayFont(page, '.player-input-group label');
        await expectDisplayFont(page, '.setup-subtitle');

        const controls = await page.evaluate(() => {
            const families = [];
            document.querySelectorAll('input, select, textarea').forEach((el) => {
                families.push(getComputedStyle(el).fontFamily);
            });
            return families;
        });
        expect(controls.length).toBeGreaterThan(0);
        for (const family of controls) {
            expect(firstFamily(family)).toBe(DISPLAY_FONT.toLowerCase());
        }
    });

    test('body text no longer falls back to the system sans', async ({page}) => {
        await gotoGame(page);
        await expectDisplayFont(page, 'body');
    });

    test('swept text stays legible and unclipped at 360 px', async ({page}) => {
        // Readability guardrail: the pixel font reads denser, so descriptions
        // and log entries keep generous leading and must not overflow a phone.
        await page.setViewportSize({width: 360, height: 640});
        await openComboModal(page);

        const description = await page.locator('#combo-modal .modal-description').evaluate((el) => {
            const style = getComputedStyle(el);
            return {
                fontSize: parseFloat(style.fontSize),
                lineHeight: parseFloat(style.lineHeight),
                scrollWidth: el.scrollWidth,
                clientWidth: el.clientWidth
            };
        });
        // Nothing shrinks below the existing 12 px floor.
        expect(description.fontSize).toBeGreaterThanOrEqual(12);
        // Pixel-font leading: at least 1.5x the size so wrapped copy breathes.
        expect(description.lineHeight / description.fontSize).toBeGreaterThanOrEqual(1.5);
        expect(description.scrollWidth).toBeLessThanOrEqual(description.clientWidth + 1);

        // Long log entries: still no horizontal clipping at 360 px.
        await page.locator('#combo-modal [data-modal-close="combo-modal"]').click();
        await expect(page.locator('#combo-modal')).not.toHaveClass(/modal--active/);
        await page.locator('#log-toggle').click();
        await expect(page.locator('#action-log')).toHaveClass(/action-log--open/);
        const entry = await page
            .locator('#action-log .log-entry')
            .first()
            .evaluate((el) => {
                const style = getComputedStyle(el);
                return {
                    fontSize: parseFloat(style.fontSize),
                    lineHeight: parseFloat(style.lineHeight),
                    scrollWidth: el.scrollWidth,
                    clientWidth: el.clientWidth
                };
            });
        expect(entry.fontSize).toBeGreaterThanOrEqual(12);
        expect(entry.lineHeight / entry.fontSize).toBeGreaterThanOrEqual(1.5);
        expect(entry.scrollWidth).toBeLessThanOrEqual(entry.clientWidth + 1);
    });

    test('numeric readouts follow the constant font (Silkscreen retired, #224)', async ({page}) => {
        await gotoGame(page);

        // The setup player-count readout used to be the last Silkscreen
        // holdout; #224 moves it onto the display font.
        await expectDisplayFont(page, '#player-count-display');
        await expectDisplayFont(page, '.form-label');

        // Nothing in the game resolves to the retired numeric font.
        const retired = await page.evaluate((retired) => {
            const firstFamily = (value) =>
                value.replace(/["']/g, '').split(',')[0].trim().toLowerCase();
            const offenders = [];
            document.querySelectorAll('body *').forEach((el) => {
                if (firstFamily(getComputedStyle(el).fontFamily) === retired) {
                    offenders.push(
                        el.id ||
                            (typeof el.className === 'string' && el.className.trim()) ||
                            el.tagName.toLowerCase()
                    );
                }
            });
            return offenders;
        }, RETIRED_FONT.toLowerCase());
        expect(retired).toEqual([]);
    });
});
