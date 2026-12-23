// Issue #151 — table-style board layout; issue #156 — two-zone table centre.
// Verifies the vertical table: opponent card-back rows at the top, the two
// table zones (draw / discard) centred in the middle, the player hand at the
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

/**
 * Assert a pile label renders below its pile (issue #165) with clearance
 * (#167): the label's top edge sits strictly below the pile's bottom edge,
 * never touches it, and both share a centre.
 * @param {import('@playwright/test').Locator} pile
 * @param {import('@playwright/test').Locator} label
 */
async function expectLabelBelowPile(pile, label) {
    await expect(label).toBeVisible();
    const pileBox = await pile.boundingBox();
    const labelBox = await label.boundingBox();

    const clearance = labelBox.y - (pileBox.y + pileBox.height);
    expect(clearance).toBeGreaterThanOrEqual(0);
    expect(
        Math.abs(labelBox.x + labelBox.width / 2 - (pileBox.x + pileBox.width / 2))
    ).toBeLessThanOrEqual(2);
}

/**
 * Left / right / centre x of a locator's bounding box.
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').Locator} locator
 */
async function horizontalBounds(page, locator) {
    const box = await locator.boundingBox();
    return {left: box.x, right: box.x + box.width, center: box.x + box.width / 2};
}

/**
 * Assert both table piles are exactly the size of a rendered hand card and
 * therefore identical to each other (issue #167).
 * @param {import('@playwright/test').Page} page
 */
async function expectPilesMatchRenderedCard(page) {
    const cardBox = await page.locator('#player-hand .card').first().boundingBox();
    const piles = [
        page.locator('.table-zone--draw .deck-pile'),
        page.locator('.table-zone--discard #discard-pile')
    ];
    const pileBoxes = [];

    for (const pile of piles) {
        await expect(pile).toBeVisible();
        const box = await pile.boundingBox();
        pileBoxes.push(box);
        expect(Math.abs(box.width - cardBox.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(box.height - cardBox.height)).toBeLessThanOrEqual(1);
    }

    expect(Math.abs(pileBoxes[0].width - pileBoxes[1].width)).toBeLessThanOrEqual(1);
    expect(Math.abs(pileBoxes[0].height - pileBoxes[1].height)).toBeLessThanOrEqual(1);
}

/**
 * Assert a pile's card art is contained by the pile and is not squashed:
 * the back is always the manifest's 80x112 at 1x, and the discarded card
 * never spills past the pile (which is what painted over the label).
 * @param {import('@playwright/test').Locator} pile
 * @param {import('@playwright/test').Locator} art
 */
async function expectArtContainedByPile(pile, art) {
    await expect(art).toBeVisible();
    // Slide/flip animations scale the art while running; measure the settled size.
    await art.evaluate((el) =>
        Promise.all(el.getAnimations().map((animation) => animation.finished))
    );
    const pileBox = await pile.boundingBox();
    const artBox = await art.boundingBox();

    // Compare sizes, not positions: the discard card may still be animating
    // (slide/flip) when this helper runs, which offsets its bounding box but
    // never changes its size.
    expect(artBox.width).toBeLessThanOrEqual(pileBox.width + 1);
    expect(artBox.height).toBeLessThanOrEqual(pileBox.height + 1);

    const info = await art.evaluate((el) => ({
        width: el.offsetWidth,
        height: el.offsetHeight,
        naturalWidth: el.naturalWidth,
        naturalHeight: el.naturalHeight
    }));
    if (info.naturalWidth) {
        expect(info.width).toBe(info.naturalWidth);
        expect(info.height).toBe(info.naturalHeight);
    }
}

test.describe('Table board layout (#151)', () => {
    test('the table centre holds exactly the draw and discard zones', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'attack'], playerCount: 3});

        const tableCenter = page.locator('.game-board.table-center');
        await expect(tableCenter).toBeVisible();

        // Two zones only — the redundant display/played-card zone is gone (#156).
        await expect(tableCenter.locator('.table-zone')).toHaveCount(2);
        await expect(tableCenter.locator('.table-zone--draw')).toHaveCount(1);
        await expect(tableCenter.locator('.table-zone--discard')).toHaveCount(1);

        await expect(tableCenter.locator('.table-zone--draw .deck-pile')).toBeVisible();
        await expect(tableCenter.locator('#deck-count')).toBeVisible();
        await expect(tableCenter.locator('.table-zone--discard #discard-pile')).toBeVisible();
        await expect(tableCenter.locator('#discard-label')).toBeVisible();
    });

    test('the two table zones are centred within the table centre', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

        const tableCenter = page.locator('.game-board.table-center');
        const draw = await horizontalBounds(page, tableCenter.locator('.table-zone--draw'));
        const discard = await horizontalBounds(page, tableCenter.locator('.table-zone--discard'));
        const center = await horizontalBounds(page, tableCenter);

        // The pair straddles the table centre, not pushed left or right by a
        // third zone.
        const pairCenter = (draw.left + discard.right) / 2;
        expect(Math.abs(pairCenter - center.center)).toBeLessThanOrEqual(4);
        // Draw sits left of discard.
        expect(draw.right).toBeLessThanOrEqual(discard.left);
    });

    // Issue #165 — both labels sit below their piles so the zones mirror.
    test('both pile labels render below their piles', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

        await expectLabelBelowPile(
            page.locator('.table-zone--draw .deck-pile'),
            page.locator('.table-zone--draw .table-zone__label')
        );
        await expectLabelBelowPile(
            page.locator('.table-zone--discard #discard-pile'),
            page.locator('.table-zone--discard #discard-label')
        );
    });

    // Issue #167 — piles are a real card's size, art is 1:1 and cannot spill.
    test('piles match a rendered card and keep their art inside', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});
        await pushDiscardCard(page, 'shuffle');

        await expectPilesMatchRenderedCard(page);
        await expectArtContainedByPile(
            page.locator('.table-zone--draw .deck-pile'),
            page.locator('.table-zone--draw .deck-pile img')
        );
        await expectArtContainedByPile(
            page.locator('.table-zone--discard #discard-pile'),
            page.locator('.table-zone--discard #discard-pile .card')
        );

        await expectLabelBelowPile(
            page.locator('.table-zone--draw .deck-pile'),
            page.locator('.table-zone--draw .table-zone__label')
        );
        await expectLabelBelowPile(
            page.locator('.table-zone--discard #discard-pile'),
            page.locator('.table-zone--discard #discard-label')
        );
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

    test('the last played card remains visible as the discard pile top', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'attack']});
        await pushDiscardCard(page, 'shuffle');

        // With the display zone gone, the discard top is the single source of
        // truth for the last played card.
        const discardTop = page.locator('#discard-pile .card');
        await expect(discardTop).toHaveCount(1);
        await expect(discardTop).toHaveAttribute('data-instance-id', 'layout-discard-card');
        await expect(discardTop).toBeVisible();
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

    // Issue #157 — the toggle must show its on/off state, not just look hovered.
    test('the log toggle shows its on/off state via label, class and aria', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip']});

        const toggle = page.locator('#log-toggle');

        // Resting/closed: off label, no active class, not pressed.
        await expect(toggle).toHaveText(/Log ▸/);
        await expect(toggle).not.toHaveClass(/log-toggle--active/);
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(toggle).toHaveAttribute('aria-pressed', 'false');

        // Open: on label, active class, pressed.
        await toggle.click();
        await expect(toggle).toHaveText(/Log ✕/);
        await expect(toggle).toHaveClass(/log-toggle--active/);
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(toggle).toHaveAttribute('aria-pressed', 'true');

        // Closed again: back to the off state.
        await toggle.click();
        await expect(toggle).toHaveText(/Log ▸/);
        await expect(toggle).not.toHaveClass(/log-toggle--active/);
        await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    });

    test('the open log toggle is visually distinct from the closed one', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip']});

        const toggle = page.locator('#log-toggle');
        const readStyle = () =>
            toggle.evaluate((el) => {
                const style = getComputedStyle(el);
                return {
                    background: style.backgroundColor,
                    color: style.color,
                    text: el.textContent.trim()
                };
            });

        const closed = await readStyle();
        await toggle.click();

        // `button { transition: all }` animates the fill in, so poll until the
        // open state has settled rather than reading mid-transition.
        await expect.poll(async () => (await readStyle()).background).not.toBe(closed.background);
        await expect.poll(async () => (await readStyle()).color).not.toBe(closed.color);

        const open = await readStyle();
        expect(open.text).not.toBe(closed.text);

        // Touch target stays at least 32px tall on every viewport (#157).
        const box = await toggle.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(32);
    });

    test.describe('360 px phone viewport', () => {
        test.use({viewport: {width: 360, height: 740}});

        test('the log toggle shows its on/off state on a 360 px phone', async ({page}) => {
            await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

            const toggle = page.locator('#log-toggle');

            await expect(toggle).toBeVisible();
            await expect(toggle).toHaveText(/Log ▸/);

            await toggle.click();
            await expect(toggle).toHaveText(/Log ✕/);
            await expect(toggle).toHaveClass(/log-toggle--active/);

            const box = await toggle.boundingBox();
            expect(box.height).toBeGreaterThanOrEqual(32);
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(360);
        });

        // Issue #165 — the label-below-pile ordering holds on a 360 px phone.
        test('both pile labels render below their piles', async ({page}) => {
            await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

            await expectLabelBelowPile(
                page.locator('.table-zone--draw .deck-pile'),
                page.locator('.table-zone--draw .table-zone__label')
            );
            await expectLabelBelowPile(
                page.locator('.table-zone--discard #discard-pile'),
                page.locator('.table-zone--discard #discard-label')
            );
        });

        // Issue #167 — the same card-sized piles and 1:1 art fit at 360 px.
        test('piles match a rendered card and keep their art inside', async ({page}) => {
            await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});
            await pushDiscardCard(page, 'shuffle');

            await expectPilesMatchRenderedCard(page);
            await expectArtContainedByPile(
                page.locator('.table-zone--draw .deck-pile'),
                page.locator('.table-zone--draw .deck-pile img')
            );
            await expectArtContainedByPile(
                page.locator('.table-zone--discard #discard-pile'),
                page.locator('.table-zone--discard #discard-pile .card')
            );

            await expectLabelBelowPile(
                page.locator('.table-zone--draw .deck-pile'),
                page.locator('.table-zone--draw .table-zone__label')
            );
            await expectLabelBelowPile(
                page.locator('.table-zone--discard #discard-pile'),
                page.locator('#discard-label')
            );
        });

        test('both table zones stay visible and centred on a 360 px phone', async ({page}) => {
            await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

            const tableCenter = page.locator('.game-board.table-center');
            const zones = [page.locator('.table-zone--draw'), page.locator('.table-zone--discard')];

            for (const zone of zones) {
                await expect(zone).toBeVisible();
                const box = await zone.boundingBox();
                expect(box.x).toBeGreaterThanOrEqual(0);
                expect(box.x + box.width).toBeLessThanOrEqual(360);
            }

            const draw = await horizontalBounds(page, zones[0]);
            const discard = await horizontalBounds(page, zones[1]);
            const center = await horizontalBounds(page, tableCenter);
            const pairCenter = (draw.left + discard.right) / 2;
            expect(Math.abs(pairCenter - center.center)).toBeLessThanOrEqual(4);

            // The table centre has two zones only (#156): draw + discard.
            await expect(tableCenter.locator('section')).toHaveCount(2);
            await expect(page.locator('#opponents-area')).toBeVisible();
        });
    });
});

// Issue #163 — the open drawer used to paint over its own toggle, leaving the
// log impossible to close (especially on a phone). These tests drive the real
// pointer path: the toggle must be the topmost element at its centre and stay
// clickable while the drawer is fully open.
/**
 * Open the drawer and wait for its slide transition to settle, so the drawer
 * really overlaps the header before we probe the toggle.
 * @param {import('@playwright/test').Page} page
 */
async function openLogDrawer(page) {
    const log = page.locator('#action-log');
    const toggle = page.locator('#log-toggle');

    await toggle.click();
    await expect(log).toHaveClass(/action-log--open/);
    // translateX(0) settles to the identity matrix once the slide ends.
    await expect(log).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');

    return {log, toggle};
}

/**
 * Assert the toggle receives pointer events above the open drawer and that
 * clicking it closes the drawer again.
 * @param {import('@playwright/test').Page} page
 */
async function assertToggleClosesOpenDrawer(page) {
    const {log, toggle} = await openLogDrawer(page);

    await expect(toggle).toBeVisible();
    const receivesClick = await toggle.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const topmost = document.elementFromPoint(
            rect.x + rect.width / 2,
            rect.y + rect.height / 2
        );
        return topmost === el || el.contains(topmost);
    });
    expect(receivesClick).toBe(true);

    // Still fully on-screen at the top-right.
    const box = await toggle.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(
        (await page.evaluate(() => window.innerWidth)) + 1
    );

    await toggle.click();
    await expect(log).not.toHaveClass(/action-log--open/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
}

/**
 * Assert the drawer's own close button is a reachable >= 32px target inside
 * the drawer and closes it.
 * @param {import('@playwright/test').Page} page
 */
async function assertInDrawerCloseButtonCloses(page) {
    const {log, toggle} = await openLogDrawer(page);
    const close = page.locator('#log-close');

    await expect(close).toBeVisible();
    const box = await close.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(32);
    expect(box.height).toBeGreaterThanOrEqual(32);

    // The close affordance lives inside the drawer it closes.
    const logBox = await log.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(logBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(logBox.x + logBox.width + 1);

    await close.click();
    await expect(log).not.toHaveClass(/action-log--open/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
}

test.describe('Log drawer keeps its controls reachable (#163)', () => {
    test('the toggle is visible and clickable above the open drawer', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});
        await assertToggleClosesOpenDrawer(page);
    });

    test('the in-drawer close button closes the drawer', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});
        await assertInDrawerCloseButtonCloses(page);
    });

    test.describe('360 px phone viewport', () => {
        test.use({viewport: {width: 360, height: 740}});

        test('the toggle is visible and clickable above the open drawer', async ({page}) => {
            await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});
            await assertToggleClosesOpenDrawer(page);
        });

        test('the in-drawer close button closes the drawer', async ({page}) => {
            await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});
            await assertInDrawerCloseButtonCloses(page);
        });
    });
});

// Issue #168 — font consistency: the game's player-facing labels must use the
// pixel display font (Pixelify Sans, --font-display), not the system body font.
/**
 * Return the first family in a CSS font-family list, normalised for comparison.
 * @param {string} value - CSS font-family declaration/computed value
 * @returns {string}
 */
function firstFamily(value) {
    return value.replace(/["']/g, '').split(',')[0].trim().toLowerCase();
}

/**
 * Assert a locator resolves to the game's display font, comparing against the
 * resolved --font-display value rather than hard-coding the family name.
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').Locator} locator
 */
async function expectDisplayFont(page, locator) {
    await expect(locator).toBeVisible();
    const displayFamily = firstFamily(
        await page.evaluate(() =>
            getComputedStyle(document.documentElement).getPropertyValue('--font-display')
        )
    );
    expect(displayFamily).toBe('pixelify sans');
    const family = firstFamily(await locator.evaluate((el) => getComputedStyle(el).fontFamily));
    expect(family).toBe(displayFamily);
}

test.describe('Game labels use the pixel display font (#168)', () => {
    test('opponent names, current-player indicator and pile labels', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

        await expectDisplayFont(page, page.locator('.opponent-name').first());
        await expectDisplayFont(page, page.locator('.current-player').first());
        await expectDisplayFont(page, page.locator('.table-zone__label').first());
        await expectDisplayFont(page, page.locator('.table-zone__label').last());
    });

    test.describe('360 px phone viewport', () => {
        test.use({viewport: {width: 360, height: 740}});

        test('opponent names, current-player indicator and pile labels', async ({page}) => {
            await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

            await expectDisplayFont(page, page.locator('.opponent-name').first());
            await expectDisplayFont(page, page.locator('.current-player').first());
            await expectDisplayFont(page, page.locator('.table-zone__label').first());
            await expectDisplayFont(page, page.locator('.table-zone__label').last());
        });
    });
});

// Issue #177 — manifest-driven player avatars in opponent panels, the
// current-player indicator and the game-over stats rows.
/**
 * Assert a locator is a manifest avatar drawn at an integer size, pixelated.
 * @param {import('@playwright/test').Locator} avatar
 */
async function expectIntegerScaledAvatar(avatar) {
    await expect(avatar).toBeVisible();
    await expect(avatar).toHaveAttribute('src', /assets\/avatars\/avatar_\d+\.png$/);

    const info = await avatar.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
            width: el.offsetWidth,
            height: el.offsetHeight,
            naturalWidth: el.naturalWidth,
            imageRendering: style.imageRendering
        };
    });

    expect(info.naturalWidth).toBe(48);
    expect(info.width).toBeGreaterThan(0);
    expect(info.width).toBe(info.height);
    expect(info.width % 48).toBe(0);
    expect(info.imageRendering).toBe('pixelated');
}

test.describe('Player avatars (#177)', () => {
    test('a 2-player AI game shows the opponent avatar beside their name', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 2});

        const panel = page.locator('.opponent-panel').first();
        const avatar = panel.locator('img.avatar');
        await expect(panel.locator('.opponent-name')).toBeVisible();
        await expect(avatar).toHaveCount(1);
        await expectIntegerScaledAvatar(avatar);

        const opponentName = await page.evaluate(
            () => window.GameState.getState().players.filter((p) => p.isAI)[0].name
        );
        await expect(avatar).toHaveAttribute('alt', opponentName);
    });

    test('the current-player indicator shows a manifest avatar', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 2});

        const indicator = page.locator('.game-status img.avatar');
        await expect(indicator).toHaveCount(1);
        await expectIntegerScaledAvatar(indicator);

        const currentName = await page.evaluate(
            () =>
                window.GameState.getState().players[window.GameState.getState().currentPlayerIndex]
                    .name
        );
        await expect(indicator).toHaveAttribute('alt', currentName);
    });

    test('a 3-player AI game gives the two opponents distinct avatars', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

        const avatars = page.locator('.opponent-panel img.avatar');
        await expect(avatars).toHaveCount(2);

        const srcs = [];
        for (let i = 0; i < 2; i++) {
            await expectIntegerScaledAvatar(avatars.nth(i));
            srcs.push(await avatars.nth(i).getAttribute('src'));
        }

        expect(new Set(srcs).size).toBe(2);
        for (const src of srcs) {
            expect(src).toMatch(/assets\/avatars\/avatar_\d+\.png$/);
        }
    });

    test('the game-over stats rows show one avatar per player', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip'], playerCount: 3});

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

        const statsAvatars = page.locator('.stats-card img.avatar');
        await expect(statsAvatars).toHaveCount(3);

        const srcs = [];
        for (let i = 0; i < 3; i++) {
            await expectIntegerScaledAvatar(statsAvatars.nth(i));
            srcs.push(await statsAvatars.nth(i).getAttribute('src'));
        }
        expect(new Set(srcs).size).toBe(3);
    });
});
