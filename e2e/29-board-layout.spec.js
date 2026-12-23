// Issue #151 — table-style board layout.
// Verifies the vertical table: opponent card-back rows at the top, the three
// table zones (draw / display / discard) in the middle, the player hand at the
// bottom, and the action log as a collapsible drawer.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

/**
 * Push a known card onto the discard pile and force a render.
 * @param {import('@playwright/test').Page} page
 * @param {string} type - Card type key from CARD_TYPES
 */
async function pushDiscardCard(page, type) {
    await page.evaluate((cardType) => {
        window.GameState.mutate(function (state) {
            const def = window.CARD_TYPES[cardType];
            state.discardPile.push({
                instanceId: 'layout-discard-card',
                type: cardType,
                emoji: def.emoji,
                name: def.name,
                cornerIcon: def.cornerIcon || null
            });
            state.lastPlayedCardId = 'layout-discard-card';
        });
        window.UIRenderer.forceRender();
    }, type);
}

test.describe('Table board layout (#151)', () => {
    test('the three table zones render inside the table centre', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'attack'], playerCount: 3});

        const tableCenter = page.locator('.game-board.table-center');
        await expect(tableCenter).toBeVisible();

        await expect(tableCenter.locator('.table-zone--draw .deck-pile')).toBeVisible();
        await expect(tableCenter.locator('#deck-count')).toBeVisible();
        await expect(tableCenter.locator('.table-zone--display #display-zone')).toBeVisible();
        await expect(tableCenter.locator('.table-zone--discard #discard-pile')).toBeVisible();
        await expect(tableCenter.locator('#discard-label')).toBeVisible();
    });

    test('opponents render at the top as compact card-back rows', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

        const opponents = page.locator('#opponents-area');
        await expect(opponents).toBeVisible();
        await expect(opponents.locator('.opponent-panel')).toHaveCount(2);

        // One manifest card back per opponent row.
        const backs = opponents.locator('.opponent-panel .card-back-mini');
        await expect(backs).toHaveCount(2);
        await expect(backs.first()).toHaveAttribute('src', /assets\/cards\/back\.png$/);
        await expect(backs.first()).toBeVisible();

        // The opponent row sits above the table centre, which sits above the hand.
        const opponentsBox = await opponents.boundingBox();
        const centerBox = await page.locator('.table-center').boundingBox();
        const handBox = await page.locator('.game-footer').boundingBox();

        expect(opponentsBox.y + opponentsBox.height).toBeLessThanOrEqual(centerBox.y + 2);
        expect(centerBox.y + centerBox.height).toBeLessThanOrEqual(handBox.y + 2);
    });

    test('the display zone shows the last played card larger than the discard top', async ({
        page
    }) => {
        await setupControlledGame(page, {handCards: ['skip', 'attack']});
        await pushDiscardCard(page, 'shuffle');

        const displayCard = page.locator('#display-zone .card');
        await expect(displayCard).toHaveCount(1);
        await expect(displayCard).toHaveAttribute('data-instance-id', 'layout-discard-card');
        await expect(displayCard).toHaveClass(/card--large/);
        await expect(displayCard).toBeVisible();

        // The discard pile still shows the same card as its top card.
        const discardTop = page.locator('#discard-pile .card');
        await expect(discardTop).toHaveAttribute('data-instance-id', 'layout-discard-card');

        // "Large" is literal: the spotlight face is bigger than the discard top.
        const displayImage = await displayCard.locator('img').boundingBox();
        const discardImage = await discardTop.locator('img').boundingBox();
        expect(displayImage.width).toBeGreaterThan(discardImage.width);
    });

    test('the action log is a collapsible drawer with its id preserved', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip']});

        const log = page.locator('#action-log');
        const toggle = page.locator('#log-toggle');

        await expect(log).toHaveCount(1);
        await expect(toggle).toBeVisible();
        await expect(log).not.toHaveClass(/action-log--open/);
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');

        await toggle.click();
        await expect(log).toHaveClass(/action-log--open/);
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');

        await toggle.click();
        await expect(log).not.toHaveClass(/action-log--open/);
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    });

    test.describe('360 px phone viewport', () => {
        test.use({viewport: {width: 360, height: 740}});

        test('all three table zones stay visible on a 360 px phone', async ({page}) => {
            await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

            const zones = [
                page.locator('.table-zone--draw'),
                page.locator('.table-zone--display'),
                page.locator('.table-zone--discard')
            ];

            for (const zone of zones) {
                await expect(zone).toBeVisible();
                const box = await zone.boundingBox();
                expect(box.x).toBeGreaterThanOrEqual(0);
                expect(box.x + box.width).toBeLessThanOrEqual(360);
            }

            await expect(page.locator('#opponents-area')).toBeVisible();
            await expect(page.locator('#display-zone')).toBeVisible();
        });
    });
});
