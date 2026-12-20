/**
 * MODULE 0: Asset Manifest
 *
 * The single source of truth for card image paths and base sizes. Consumers
 * (renderer, and later the server) work with card *types* and look their image
 * files up here — no other module knows a path like `assets/cards/defuse.png`.
 *
 * Output (default export, deep-frozen):
 * - ASSETS.cards[type].face — { src, width, height } full card face, 80×112
 * - ASSETS.cards[type].icon — { src, width, height } corner/icon art, 32×32
 * - ASSETS.back            — { src, width, height } card back, 80×112
 * - ASSETS.table           — { src, width, height } tileable table tile, 64×64
 *
 * Dependencies: none (loaded before module 01; the 13 type ids below are
 * verified against CARD_TYPES by test/unit/assets-manifest.test.js).
 *
 * No DOM access, no side effects — pure data.
 */

// ========== BASE SIZES ==========

const FACE_WIDTH = 80;
const FACE_HEIGHT = 112;
const ICON_WIDTH = 32;
const ICON_HEIGHT = 32;
const TABLE_SIZE = 64;

// ========== CARD TYPES ==========

/**
 * Card type ids that have art. Must match the keys of CARD_TYPES in module 01.
 * @type {Array<string>}
 */
const CARD_TYPE_IDS = [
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

// ========== BUILDERS ==========

/**
 * Create one frozen image entry.
 * @param {string} src - Path relative to the project root
 * @param {number} width - Base width in pixels
 * @param {number} height - Base height in pixels
 * @returns {{src: string, width: number, height: number}} Frozen image entry
 */
function image(src, width, height) {
    return Object.freeze({src, width, height});
}

/**
 * Create the frozen { face, icon } asset pair for one card type.
 * @param {string} type - Card type id
 * @returns {{face: Object, icon: Object}} Frozen asset pair
 */
function cardAssets(type) {
    return Object.freeze({
        face: image(`assets/cards/${type}.png`, FACE_WIDTH, FACE_HEIGHT),
        icon: image(`assets/icons/${type}.png`, ICON_WIDTH, ICON_HEIGHT)
    });
}

// ========== MANIFEST ==========

const CARDS = Object.freeze(
    CARD_TYPE_IDS.reduce((acc, type) => {
        acc[type] = cardAssets(type);
        return acc;
    }, {})
);

/**
 * Deep-frozen asset manifest.
 * @type {{cards: Object<string, {face: Object, icon: Object}>, back: Object, table: Object}}
 */
const ASSETS = Object.freeze({
    cards: CARDS,
    back: image('assets/cards/back.png', FACE_WIDTH, FACE_HEIGHT),
    table: image('assets/table/felt.png', TABLE_SIZE, TABLE_SIZE)
});

export default ASSETS;
