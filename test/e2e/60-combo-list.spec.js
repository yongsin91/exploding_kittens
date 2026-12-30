// Issue #301 — the combo modal lists every combo the hand can form (name,
// one-line effect, card thumbnails). Clicking an entry glows its constituent
// cards in the selector grid; it is a guide only, never a selection.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

const ENTRIES = '#combo-list .combo-list__entry';
const HIGHLIGHTED = '#combo-card-selector .card.card--combo-candidate';
const SELECTED = '#combo-card-selector .card.card--selected';

async function openComboModal(page) {
    await page.locator('#player-hand .card.card--cat').first().click();
    await expect(page.locator('#combo-modal')).toHaveClass(/modal--active/);
}

async function highlightedIds(page) {
    return page
        .locator(HIGHLIGHTED)
        .evaluateAll((els) => els.map((el) => el.dataset.instanceId).sort());
}

test.describe('Combo list in the combo modal (#301)', () => {
    test('a single pair lists one entry with both thumbnails, and clicking toggles its glow', async ({
        page
    }) => {
        await setupControlledGame(page, {
            handCards: ['tacocat', 'tacocat', 'skip', 'defuse', 'nope']
        });
        await openComboModal(page);

        await expect(page.locator(ENTRIES)).toHaveCount(1);
        const entry = page.locator(ENTRIES).first();
        await expect(entry).toContainText('Two of a Kind');
        await expect(entry).toContainText('Steal a random card from any player.');
        const thumbnails = entry.locator('.combo-list__thumbnails .card');
        await expect(thumbnails).toHaveCount(2);

        await entry.click();
        expect(await highlightedIds(page)).toEqual(['test-card-0', 'test-card-1']);

        await entry.click();
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(0);
    });

    test('lists every combo the hand can form and switching entries moves the glow', async ({
        page
    }) => {
        await setupControlledGame(page, {
            handCards: [
                'tacocat',
                'tacocat',
                'cattermelon',
                'cattermelon',
                'hairy_potato_cat',
                'beard_cat',
                'rainbow_cat'
            ]
        });
        await openComboModal(page);

        await expect(page.locator(ENTRIES)).toHaveCount(3);
        await expect(page.locator(ENTRIES).nth(0)).toContainText('Two of a Kind');
        await expect(page.locator(ENTRIES).nth(1)).toContainText('Two of a Kind');
        await expect(page.locator(ENTRIES).nth(2)).toContainText('Five Different');

        await page.locator(ENTRIES).nth(0).click();
        expect(await highlightedIds(page)).toEqual(['test-card-0', 'test-card-1']);

        await page.locator(ENTRIES).nth(1).click();
        expect(await highlightedIds(page)).toEqual(['test-card-2', 'test-card-3']);
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(2);
    });

    test('three of an icon lists both a pair and a triple entry', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['beard_cat', 'beard_cat', 'beard_cat', 'skip', 'defuse']
        });
        await openComboModal(page);

        await expect(page.locator(ENTRIES)).toHaveCount(2);
        await expect(page.locator(ENTRIES).nth(0)).toContainText('Two of a Kind');
        await expect(page.locator(ENTRIES).nth(1)).toContainText('Three of a Kind');

        await page.locator(ENTRIES).nth(1).click();
        expect(await highlightedIds(page)).toEqual(['test-card-0', 'test-card-1', 'test-card-2']);
    });

    test('clicking an entry is a guide only and never selects cards', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['tacocat', 'tacocat', 'skip', 'defuse', 'nope']
        });
        await openComboModal(page);

        await page.locator(ENTRIES).first().click();

        await expect(page.locator(HIGHLIGHTED)).toHaveCount(2);
        await expect(page.locator(SELECTED)).toHaveCount(0);
    });

    test('the five-different entry shows five distinct-icon thumbnails', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['tacocat', 'cattermelon', 'hairy_potato_cat', 'beard_cat', 'rainbow_cat']
        });
        await openComboModal(page);

        const entries = page.locator(ENTRIES);
        await expect(entries).toHaveCount(1);
        await expect(entries.first()).toContainText('Five Different');
        await expect(entries.first()).toContainText('Pick any card from the discard pile.');

        const thumbnails = entries.first().locator('.combo-list__thumbnails .card');
        await expect(thumbnails).toHaveCount(5);
        const types = await thumbnails.evaluateAll((els) => els.map((el) => el.dataset.cardType));
        expect(new Set(types).size).toBe(5);
    });

    test('the glow clears when the modal closes and the next open starts clean', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['tacocat', 'tacocat', 'skip', 'defuse', 'nope']
        });
        await openComboModal(page);

        await page.locator(ENTRIES).first().click();
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(2);

        await page.locator('[data-modal-close="combo-modal"]').click();
        await expect(page.locator('#combo-modal')).not.toHaveClass(/modal--active/);

        await openComboModal(page);
        await expect(page.locator(HIGHLIGHTED)).toHaveCount(0);
        await expect(page.locator('.combo-list__entry--active')).toHaveCount(0);
    });

    test('the list stays inside the modal on a 390px phone', async ({page}) => {
        await page.setViewportSize({width: 390, height: 844});
        await setupControlledGame(page, {
            handCards: [
                'tacocat',
                'tacocat',
                'cattermelon',
                'cattermelon',
                'hairy_potato_cat',
                'beard_cat',
                'rainbow_cat'
            ]
        });
        await openComboModal(page);

        await expect(page.locator(ENTRIES)).toHaveCount(3);

        const overflow = await page.locator('#combo-modal .modal-body').evaluate((body) => ({
            scrollWidth: body.scrollWidth,
            clientWidth: body.clientWidth
        }));
        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);

        for (let i = 0; i < 3; i++) {
            const box = await page.locator(ENTRIES).nth(i).boundingBox();
            expect(box.width).toBeLessThanOrEqual(overflow.clientWidth);
        }
    });
});
