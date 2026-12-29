// Screenshot baselines for the pixel-art graphics upgrade (issue #93).
// Every snapshot is taken on a controlled game (explicit hand, deck and AI
// hands) at deviceScaleFactor 1 with reduced motion, disabled animations and
// the self-hosted pixel font loaded, so comparisons are pixel-identical.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

// Must match the keys of CARD_TYPES / the asset manifest (module 00).
const ALL_CARD_TYPES = [
    'exploding_kitten',
    'defuse',
    'nope',
    'attack',
    'skip',
    'favor',
    'shuffle',
    'see_the_future',
    'tacocat',
    'cattermelon',
    'hairy_potato_cat',
    'beard_cat',
    'rainbow_cat'
];

// A normal-sized opening hand and a fixed draw pile: no random deal.
const INITIAL_HAND = ['defuse', 'skip', 'nope', 'attack', 'favor'];
const FIXED_DECK = ['defuse', 'skip', 'nope', 'attack', 'see_the_future'];
const FIXED_AI_HAND = ['tacocat', 'cattermelon', 'beard_cat', 'rainbow_cat', 'hairy_potato_cat'];

const ANIMATIONS_OFF = {animations: 'disabled'};

/**
 * Start a controlled game and wait for the pixel font before any capture.
 * @param {import('@playwright/test').Page} page
 * @param {object} [options] - Overrides passed to setupControlledGame
 */
async function openControlledGame(page, options = {}) {
    await setupControlledGame(
        page,
        Object.assign(
            {
                handCards: INITIAL_HAND,
                deckCards: FIXED_DECK,
                aiHandCards: FIXED_AI_HAND
            },
            options
        )
    );
    await page.evaluate(() => document.fonts.ready);
}

/**
 * Fill the discard pile with one card of every type and open the discard
 * browser, which renders the 80x112 faces at 1x.
 * @param {import('@playwright/test').Page} page
 */
async function openDiscardBrowserWithEveryCard(page) {
    await page.evaluate((cardTypes) => {
        window.GameState.mutate(function (state) {
            state.discardPile = cardTypes.map(function (type, index) {
                const def = window.CARD_TYPES[type];
                return {
                    instanceId: 'screenshot-discard-' + index,
                    type: type,
                    emoji: def.emoji,
                    name: def.name,
                    cornerIcon: def.cornerIcon || null
                };
            });
            state.activeModal = 'discard-browser-modal';
            state.modalData = {};
        });
        window.UIRenderer.forceRender();
    }, ALL_CARD_TYPES);

    await expect(page.locator('#discard-browser-modal')).toHaveClass(/modal--active/);
    await expect(page.locator('#discard-cards .card')).toHaveCount(ALL_CARD_TYPES.length);
}

test.describe('Screenshot baselines (#93)', () => {
    test.use({deviceScaleFactor: 1, contextOptions: {reducedMotion: 'reduce'}});

    test('snapshot preconditions are deterministic', async ({page}) => {
        await openControlledGame(page);

        await expect(page.locator('#player-hand .card')).toHaveCount(INITIAL_HAND.length);

        const env = await page.evaluate(() => ({
            devicePixelRatio: window.devicePixelRatio,
            fontStatus: document.fonts.status,
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        }));
        expect(env.devicePixelRatio).toBe(1);
        expect(env.fontStatus).toBe('loaded');
        expect(env.reducedMotion).toBe(true);
    });

    test.describe('desktop 1280x720', () => {
        test.use({viewport: {width: 1280, height: 720}});

        test('initial game screen', async ({page}) => {
            // Full-page captures include the self-hosted pixel font, whose
            // hinting differs between the dev machine and GitHub's ubuntu
            // runners, so a dev-machine baseline can never match in CI.
            // Element-scoped baselines still run there and catch asset
            // regressions; run this one locally to check full-page rendering.
            test.skip(!!process.env.CI, 'full-page baselines are machine-specific; run locally');

            await openControlledGame(page);

            await expect(page).toHaveScreenshot('initial-game-desktop.png', {
                ...ANIMATIONS_OFF,
                mask: [page.locator('#action-log')]
            });
        });

        test('every card type as an icon in the hand', async ({page}) => {
            await openControlledGame(page, {handCards: ALL_CARD_TYPES});

            const hand = page.locator('#player-hand .card');
            await expect(hand).toHaveCount(ALL_CARD_TYPES.length);
            for (let i = 0; i < ALL_CARD_TYPES.length; i++) {
                await expect(hand.nth(i)).toHaveAttribute('data-card-type', ALL_CARD_TYPES[i]);
            }

            await expect(page.locator('#player-hand')).toHaveScreenshot(
                'hand-icons-desktop.png',
                ANIMATIONS_OFF
            );
        });

        test('card back on the deck pile', async ({page}) => {
            await openControlledGame(page);

            await expect(page.locator('.deck-pile img')).toHaveAttribute('src', /back\.png$/);
            await expect(page.locator('.deck-pile')).toHaveScreenshot(
                'card-back-deck-pile.png',
                ANIMATIONS_OFF
            );
        });

        test('table background', async ({page}) => {
            await openControlledGame(page);

            await page.addStyleTag({content: '.game-container {visibility: hidden;}'});

            await expect(page).toHaveScreenshot('table-background.png', {
                ...ANIMATIONS_OFF,
                clip: {x: 0, y: 0, width: 256, height: 256}
            });
        });
    });

    test.describe('phone 390x844', () => {
        test.use({viewport: {width: 390, height: 844}});

        test('initial game screen', async ({page}) => {
            // See the desktop guard above: full-page captures depend on the
            // host's font rendering, so they are local-only.
            test.skip(!!process.env.CI, 'full-page baselines are machine-specific; run locally');

            await openControlledGame(page);

            await expect(page).toHaveScreenshot('initial-game-phone.png', {
                ...ANIMATIONS_OFF,
                mask: [page.locator('#action-log')]
            });
        });

        test('every card type as an icon in the hand', async ({page}) => {
            await openControlledGame(page, {handCards: ALL_CARD_TYPES});

            await expect(page.locator('#player-hand .card')).toHaveCount(ALL_CARD_TYPES.length);

            await expect(page.locator('#player-hand')).toHaveScreenshot(
                'hand-icons-phone.png',
                ANIMATIONS_OFF
            );
        });
    });

    test.describe('card faces at 1x', () => {
        test.use({viewport: {width: 1280, height: 1100}});

        test('discard browser with one card of every type', async ({page}) => {
            await openControlledGame(page, {handCards: ALL_CARD_TYPES});
            await openDiscardBrowserWithEveryCard(page);

            // The browser scrolls its grid after 400 px; expand it so all 13
            // faces are on the single captured surface.
            await page.addStyleTag({
                content: '#discard-cards {max-height: none; overflow: visible;}'
            });

            const faces = page.locator('#discard-cards img');
            await expect(faces).toHaveCount(ALL_CARD_TYPES.length);
            const sizes = await faces.evaluateAll((images) =>
                images.map((img) => ({width: img.offsetWidth, height: img.offsetHeight}))
            );
            for (const size of sizes) {
                expect(size).toEqual({width: 80, height: 112});
            }

            await expect(page.locator('#discard-browser-modal .modal-content')).toHaveScreenshot(
                'card-faces-1x.png',
                ANIMATIONS_OFF
            );
        });
    });
});
