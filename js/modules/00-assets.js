// Module 0 — Asset Manifest (overview: TECHNICAL.md § Module 0)

const FACE_WIDTH = 80;
const FACE_HEIGHT = 112;
const ICON_WIDTH = 32;
const ICON_HEIGHT = 32;
const TABLE_SIZE = 64;

// Card type ids that have art. Must match the keys of CARD_TYPES in module 01.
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

function image(src, width, height) {
    return Object.freeze({src, width, height});
}

function cardAssets(type) {
    return Object.freeze({
        face: image(`assets/cards/${type}.png`, FACE_WIDTH, FACE_HEIGHT),
        icon: image(`assets/icons/${type}.png`, ICON_WIDTH, ICON_HEIGHT)
    });
}

const CARDS = Object.freeze(
    CARD_TYPE_IDS.reduce((acc, type) => {
        acc[type] = cardAssets(type);
        return acc;
    }, {})
);

const ASSETS = Object.freeze({
    cards: CARDS,
    back: image('assets/cards/back.png', FACE_WIDTH, FACE_HEIGHT),
    table: image('assets/table/felt.png', TABLE_SIZE, TABLE_SIZE)
});

export default ASSETS;
