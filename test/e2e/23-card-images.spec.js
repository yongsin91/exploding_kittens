// Card rendering from the asset manifest (issue #90).
// Verifies that cards are drawn as <img> elements sourced from ASSETS at
// integer pixel scales (icon 32/64 px, face 80 px), with no card emoji left in
// the DOM — and that face-down surfaces show the manifest card back.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

// Astral pictographs plus the BMP symbols the old card emoji used (⚔ U+2694, ⏭ U+23ED).
const CARD_EMOJI = /[\u{1F000}-\u{1FAFF}\u{2694}\u{23ED}]/u;

// Every displayed card-art width must be an integer multiple of a base size
// (icon 32 × {1,2}, face 80 × {1,2,3}).
const INTEGER_CARD_ART_WIDTHS = [32, 64, 80, 160, 240];

/**
 * Open the See the Future modal directly from game state, bypassing the
 * nope window so the test only exercises rendering.
 * @param {import('@playwright/test').Page} page
 */
async function openPeekModal(page) {
    await page.evaluate(() => {
        window.GameState.mutate(function (state) {
            state.modalData = {peekedCards: state.drawPile.slice(0, 3)};
            state.activeModal = 'peek-modal';
        });
        window.UIRenderer.forceRender();
    });
    await expect(page.locator('#peek-modal')).toHaveClass(/modal--active/);
}

test.describe('Card images (#90)', () => {
    test('hand cards render the manifest icon with alt = card name', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['defuse', 'attack', 'tacocat', 'see_the_future', 'nope']
        });

        const cards = page.locator('#player-hand .card');
        await expect(cards).toHaveCount(5);

        for (let i = 0; i < 5; i++) {
            const card = cards.nth(i);
            const type = await card.getAttribute('data-card-type');
            const img = card.locator('img');
            await expect(img).toHaveCount(1);

            const name = (await card.locator('.card-name').textContent()).trim();
            await expect(img).toHaveAttribute('alt', name);
            await expect(img).toHaveAttribute('src', new RegExp(`assets/icons/${type}\\.png$`));
            // Attributes carry the manifest base size, not the displayed size.
            await expect(img).toHaveAttribute('width', '32');
            await expect(img).toHaveAttribute('height', '32');
        }
    });

    test('no card emoji is rendered anywhere on the game screen', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['defuse', 'attack', 'tacocat', 'see_the_future', 'nope']
        });

        // The old emoji span is gone.
        await expect(page.locator('.card-emoji')).toHaveCount(0);

        // No rendered card text contains a card emoji.
        const cardTexts = await page.locator('.card').allTextContents();
        expect(cardTexts.length).toBeGreaterThan(0);
        for (const text of cardTexts) {
            expect(text).not.toMatch(CARD_EMOJI);
        }

        // The three-of-a-kind dropdown lists card names only.
        const optionTexts = await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.activeModal = 'three-kind-modal';
            });
            window.UIRenderer.forceRender();
            return Array.from(document.querySelectorAll('#card-name-select option')).map(
                (option) => option.textContent
            );
        });
        expect(optionTexts.length).toBe(13);
        for (const text of optionTexts) {
            expect(text).not.toMatch(CARD_EMOJI);
            expect(text.trim().length).toBeGreaterThan(0);
        }
    });

    test('peek modal shows the 80x112 face image at 1x', async ({page}) => {
        await setupControlledGame(page);
        await openPeekModal(page);

        const peekCard = page.locator('#peek-cards .card').first();
        await expect(peekCard).toHaveClass(/card--large/);

        const img = peekCard.locator('img');
        await expect(img).toBeVisible();

        const info = await img.evaluate((el) => ({
            naturalWidth: el.naturalWidth,
            naturalHeight: el.naturalHeight,
            width: el.offsetWidth,
            height: el.offsetHeight,
            src: el.getAttribute('src')
        }));

        expect(info.naturalWidth).toBe(80);
        expect(info.naturalHeight).toBe(112);
        // Face at 1× — no fractional downscaling of pixel art.
        expect(info.width).toBe(80);
        expect(info.height).toBe(112);
        expect(info.src).toMatch(/assets\/cards\/[a-z_]+\.png$/);
        await expect(img).toHaveAttribute('width', '80');
        await expect(img).toHaveAttribute('height', '112');
    });

    test('card art is pixelated and shown at integer multiples of the base size', async ({
        page
    }) => {
        await setupControlledGame(page, {
            handCards: ['defuse', 'attack', 'tacocat', 'see_the_future', 'nope']
        });
        await openPeekModal(page);

        const infos = await page.locator('.card img').evaluateAll((els) =>
            els.map((el) => ({
                width: el.offsetWidth,
                height: el.offsetHeight,
                rendering: getComputedStyle(el).imageRendering,
                src: el.getAttribute('src')
            }))
        );

        // 5 hand icons + 3 peek faces.
        expect(infos.length).toBe(8);
        for (const info of infos) {
            expect(info.src).toMatch(/^assets\//);
            expect(info.rendering).toBe('pixelated');
            expect(INTEGER_CARD_ART_WIDTHS).toContain(info.width);
        }
    });

    test('discard pile, opponent panel and deck pile show manifest art', async ({page}) => {
        await setupControlledGame(page);

        // Put a known card on top of the discard pile.
        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const def = window.CARD_TYPES.shuffle;
                state.discardPile.push({
                    instanceId: 'card-images-discard',
                    type: 'shuffle',
                    emoji: def.emoji,
                    name: def.name,
                    cornerIcon: def.cornerIcon || null
                });
            });
            window.UIRenderer.forceRender();
        });

        const discardImg = page.locator('#discard-pile .card img').first();
        await expect(discardImg).toHaveCount(1);
        await expect(discardImg).toHaveAttribute('alt', 'Shuffle');
        await expect(discardImg).toHaveAttribute('src', /assets\/icons\/shuffle\.png$/);

        // Opponent hands stay face down — the manifest card back is shown.
        const backImg = page.locator('.card-back-mini').first();
        await expect(backImg).toBeVisible();
        await expect(backImg).toHaveAttribute('src', /assets\/cards\/back\.png$/);
        await expect(backImg).toHaveAttribute('alt', 'Card back');

        // Deck pile also renders the manifest back instead of a glyph.
        const deckImg = page.locator('.deck-pile img').first();
        await expect(deckImg).toHaveAttribute('src', /assets\/cards\/back\.png$/);
        await expect(deckImg).toHaveAttribute('alt', 'Card back');
        await expect(deckImg).toHaveAttribute('width', '80');
        await expect(deckImg).toHaveAttribute('height', '112');
    });

    test('three-of-a-kind options stay text-only and preview the named icon', async ({page}) => {
        await setupControlledGame(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.activeModal = 'three-kind-modal';
            });
            window.UIRenderer.forceRender();
        });
        await expect(page.locator('#three-kind-modal')).toHaveClass(/modal--active/);

        const dropdown = await page.evaluate(() => {
            const select = document.querySelector('#card-name-select');
            const preview = document.querySelector('#card-name-preview');
            const img = preview && preview.querySelector('img');
            return {
                optionHtml: select.innerHTML,
                optionCount: select.options.length,
                selected: select.value,
                previewCount: preview ? preview.querySelectorAll('img').length : 0,
                previewSrc: img && img.getAttribute('src'),
                previewWidth: img && img.getAttribute('width'),
                previewHeight: img && img.getAttribute('height')
            };
        });

        // A native <option> cannot hold an image, so the dropdown stays text-only.
        expect(dropdown.optionHtml).not.toMatch(/<img/i);
        expect(dropdown.optionCount).toBe(13);

        // The named type's 32x32 manifest icon is previewed next to the dropdown.
        expect(dropdown.previewCount).toBe(1);
        expect(dropdown.previewSrc).toBe(`assets/icons/${dropdown.selected}.png`);
        expect(dropdown.previewWidth).toBe('32');
        expect(dropdown.previewHeight).toBe('32');
    });

    test('the manifest is the single source of truth for card art paths', async ({page}) => {
        await setupControlledGame(page, {
            handCards: ['defuse', 'rainbow_cat', 'exploding_kitten']
        });

        const manifest = await page.evaluate(async () => {
            const module = await import('./js/modules/00-assets.js');
            return module.default;
        });

        expect(Object.keys(manifest.cards).length).toBe(13);
        expect(manifest.back.src).toBe('assets/cards/back.png');

        const sources = await page
            .locator('#player-hand .card img')
            .evaluateAll((els) => els.map((el) => el.getAttribute('src')));

        const expected = ['defuse', 'rainbow_cat', 'exploding_kitten'].map(
            (type) => manifest.cards[type].icon.src
        );
        // The hand groups identical cards by type (#228), so compare the set,
        // not acquisition order.
        expect(sources.slice().sort()).toEqual(expected.slice().sort());
    });
});
