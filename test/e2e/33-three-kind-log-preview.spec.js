// Issue #194 — Three-of-a-kind logs the wrong action and the named-card
// preview is stacked above the dropdown instead of sitting beside it.
//
// Repro finding: the dropdown defaults to "Exploding Kitten", which no living
// target ever holds. resolveThreeOfAKind() returned early without logging a
// COMBO_RESOLVED entry, so the action log kept showing the previous Favor
// entries — reading as if the combo had played a Favor. The preview was a
// full-width centred block, so it rendered on its own row.

const {test, expect} = require('@playwright/test');
const {setupControlledGame, dismissNopeIfPresent} = require('./helpers');

// Astral pictographs plus the BMP symbols the legacy card emoji used.
const CARD_EMOJI = /[\u{1F000}-\u{1FAFF}\u{2694}\u{23ED}]/u;

async function actionLog(page) {
    return page.evaluate(() => JSON.parse(JSON.stringify(window.GameState.getState().actionLog)));
}

async function handTypes(page) {
    return page.evaluate(() =>
        window.GameState.getState().players[0].hand.map((card) => card.type)
    );
}

/**
 * Play a three-tacocat combo through the real UI, then resolve the naming
 * modal. Returns the dropdown value that was submitted.
 * @param {import('@playwright/test').Page} page
 * @param {string|null} namedCard - Card type to select, or null to keep the default
 */
async function playThreeTacocats(page, namedCard = null) {
    await page.locator('#player-hand .card[data-card-type="tacocat"]').first().click();
    await page.waitForTimeout(400);

    const comboCards = page.locator('#combo-card-selector .card');
    await expect(comboCards).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
        await comboCards.nth(i).click();
        await page.waitForTimeout(100);
    }
    await page.locator('#combo-confirm-btn').click();

    await dismissNopeIfPresent(page);
    await expect(page.locator('#three-kind-modal')).toHaveClass(/modal--active/, {timeout: 10000});

    if (namedCard) {
        await page.locator('#card-name-select').selectOption(namedCard);
    }
    const submitted = await page.locator('#card-name-select').inputValue();
    await page.locator('#three-kind-confirm-btn').click();
    await page.waitForTimeout(500);
    return submitted;
}

async function openNamingModal(page) {
    await page.evaluate(() => {
        window.GameState.mutate(function (state) {
            state.activeModal = 'three-kind-modal';
            state.modalData = {};
        });
        window.UIRenderer.forceRender();
    });
    await expect(page.locator('#three-kind-modal')).toHaveClass(/modal--active/);
    await expect(page.locator('#card-name-preview')).toBeVisible();
    // Let the modal's slide-in animation settle before measuring boxes.
    await page
        .locator('#three-kind-modal .modal-content')
        .evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
}

async function measurePreviewAndDropdown(page) {
    return page.evaluate(() => {
        const select = document.getElementById('card-name-select').getBoundingClientRect();
        const preview = document.getElementById('card-name-preview').getBoundingClientRect();
        return {
            select: {
                left: select.left,
                right: select.right,
                top: select.top,
                bottom: select.bottom,
                height: select.height
            },
            preview: {
                left: preview.left,
                right: preview.right,
                top: preview.top,
                bottom: preview.bottom,
                width: preview.width,
                height: preview.height
            },
            viewportWidth: window.innerWidth,
            documentWidth: document.documentElement.scrollWidth
        };
    });
}

test.describe('Issue #194 — three-of-a-kind log', () => {
    test('logs the combo rather than leaving a stale Favor entry when the target lacks the named card', async ({
        page
    }) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'tacocat', 'favor', 'favor'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle'],
            aiHandCards: ['skip', 'defuse']
        });

        // A real Favor earlier in the turn puts Favor wording in the log.
        await page.locator('#player-hand .card[data-card-type="favor"]').first().click();
        await page.waitForFunction(
            () => {
                const state = window.GameState.getState();
                return (
                    state.activeModal === null &&
                    state.actionLog.some((entry) => entry.type === 'FAVER_GIVEN')
                );
            },
            null,
            {timeout: 10000}
        );

        const before = await actionLog(page);
        const favorEntriesBefore = before.filter(
            (entry) => entry.type === 'CARD_PLAYED' && entry.cardType === 'favor'
        ).length;
        expect(favorEntriesBefore).toBe(1);

        // The dropdown's default is Exploding Kitten, which the target never has.
        const submitted = await playThreeTacocats(page);
        expect(submitted).toBe('exploding_kitten');

        const after = await actionLog(page);
        const comboEntries = after.filter(
            (entry) => entry.type === 'COMBO_RESOLVED' && entry.comboType === 'three_of_a_kind'
        );
        expect(comboEntries).toHaveLength(1);

        const combo = comboEntries[0];
        expect(combo.description).toContain('played Three of a Kind (Tacocat)');
        expect(combo.description).not.toMatch(CARD_EMOJI);

        const favorEntriesAfter = after.filter(
            (entry) => entry.type === 'CARD_PLAYED' && entry.cardType === 'favor'
        ).length;
        expect(favorEntriesAfter).toBe(favorEntriesBefore);
        expect(after[after.length - 1]).toBe(combo);

        // No Favor card was spent by the combo.
        expect(await handTypes(page)).toContain('favor');
    });

    test('logs the stolen card by name when the steal succeeds', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'tacocat', 'tacocat', 'favor', 'skip'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle'],
            aiHandCards: ['tacocat', 'skip', 'defuse']
        });

        await playThreeTacocats(page, 'tacocat');

        const log = await actionLog(page);
        const combo = log.find(
            (entry) => entry.type === 'COMBO_RESOLVED' && entry.comboType === 'three_of_a_kind'
        );
        expect(combo).toBeTruthy();
        expect(combo.description).toContain('played Three of a Kind (Tacocat)');
        expect(combo.description).toContain('stole the Tacocat from AI-1');
        expect(combo.description).not.toMatch(CARD_EMOJI);

        const favorEntries = log.filter(
            (entry) => entry.type === 'CARD_PLAYED' && entry.cardType === 'favor'
        );
        expect(favorEntries).toHaveLength(0);
    });
});

test.describe('Issue #194 — named-card preview layout', () => {
    test('preview sits beside the dropdown on desktop', async ({page}) => {
        await setupControlledGame(page);
        await openNamingModal(page);

        const layout = await measurePreviewAndDropdown(page);
        const verticalOverlap =
            Math.min(layout.preview.bottom, layout.select.bottom) -
            Math.max(layout.preview.top, layout.select.top);

        expect(verticalOverlap).toBeGreaterThan(0);
        expect(layout.preview.left).toBeGreaterThanOrEqual(layout.select.right - 0.5);
        expect(layout.preview.width).toBe(32);
        expect(layout.preview.height).toBe(32);
        expect(layout.select.height).toBeGreaterThanOrEqual(32);
    });

    test.describe('360 px phone viewport', () => {
        test.use({viewport: {width: 360, height: 740}});

        test('preview sits beside the dropdown without overflowing', async ({page}) => {
            await setupControlledGame(page);
            await openNamingModal(page);

            const layout = await measurePreviewAndDropdown(page);
            const verticalOverlap =
                Math.min(layout.preview.bottom, layout.select.bottom) -
                Math.max(layout.preview.top, layout.select.top);

            expect(verticalOverlap).toBeGreaterThan(0);
            expect(layout.preview.left).toBeGreaterThanOrEqual(layout.select.right - 0.5);
            expect(layout.preview.width).toBe(32);
            expect(layout.preview.height).toBe(32);
            expect(layout.select.height).toBeGreaterThanOrEqual(32);
            expect(layout.preview.right).toBeLessThanOrEqual(layout.viewportWidth);
            expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
        });
    });
});
