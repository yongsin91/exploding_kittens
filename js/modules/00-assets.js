// Module 0 — Asset Manifest (overview: TECHNICAL.md § Module 0)

const FACE_WIDTH = 80;
const FACE_HEIGHT = 112;
const ICON_WIDTH = 32;
const ICON_HEIGHT = 32;
const TABLE_SIZE = 64;
const AVATAR_SIZE = 48;
const AVATAR_COUNT = 6;
const EFFECT_FRAME_WIDTH = 80;
const EFFECT_FRAME_HEIGHT = 112;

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

const EFFECT_DEFINITIONS = Object.freeze({
    explosion: Object.freeze({frames: 12, duration: 900}),
    defuse: Object.freeze({frames: 10, duration: 750}),
    nope: Object.freeze({frames: 8, duration: 600}),
    shuffle: Object.freeze({frames: 10, duration: 750}),
    draw: Object.freeze({frames: 8, duration: 600})
});

function effectAsset(name) {
    const definition = EFFECT_DEFINITIONS[name];

    return Object.freeze({
        src: `assets/effects/${name}.png`,
        frameWidth: EFFECT_FRAME_WIDTH,
        frameHeight: EFFECT_FRAME_HEIGHT,
        frames: definition.frames,
        duration: definition.duration
    });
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

const EFFECTS = Object.freeze(
    Object.keys(EFFECT_DEFINITIONS).reduce((acc, name) => {
        acc[name] = effectAsset(name);
        return acc;
    }, {})
);

const SFX_DEFINITIONS = Object.freeze({
    draw: 150,
    play: 120,
    explode: 700,
    defuse: 330,
    nope: 260,
    shuffle: 420,
    favor: 320,
    win: 720,
    lose: 720
});

const SFX = Object.freeze(
    Object.keys(SFX_DEFINITIONS).reduce((acc, name) => {
        acc[name] = Object.freeze({
            src: `assets/sfx/${name}.wav`,
            duration: SFX_DEFINITIONS[name]
        });
        return acc;
    }, {})
);

const AVATARS = Object.freeze(
    Array.from({length: AVATAR_COUNT}, (unused, index) =>
        Object.freeze({
            src: `assets/avatars/avatar_${index + 1}.png`,
            size: AVATAR_SIZE
        })
    )
);

const ASSETS = Object.freeze({
    cards: CARDS,
    back: image('assets/cards/back.png', FACE_WIDTH, FACE_HEIGHT),
    table: image('assets/table/felt.png', TABLE_SIZE, TABLE_SIZE),
    effects: EFFECTS,
    sfx: SFX,
    avatars: AVATARS
});

export default ASSETS;
