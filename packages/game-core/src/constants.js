// Module 1 — Constants (overview: TECHNICAL.md § Module 1)

const CARD_TYPES = {
    exploding_kitten: {
        id: 'exploding_kitten',
        name: 'Exploding Kitten',
        emoji: '💥',
        color: '#ff4444',
        description: 'Draw it and die (unless you have a Defuse)',
        count: 4,
        isCat: false,
        cornerIcon: null
    },

    defuse: {
        id: 'defuse',
        name: 'Defuse',
        emoji: '🔧',
        color: '#44aa44',
        description: 'Play when you draw an Exploding Kitten to save yourself',
        count: 6,
        isCat: false,
        cornerIcon: null
    },

    nope: {
        id: 'nope',
        name: 'Nope',
        emoji: '🚫',
        color: '#ff8800',
        description: 'Cancel any action (except Exploding Kitten/Defuse)',
        count: 5,
        isCat: false,
        cornerIcon: null
    },

    attack: {
        id: 'attack',
        name: 'Attack',
        emoji: '⚔️',
        color: '#ff4444',
        description: 'End turn without drawing. Next player takes 2 turns in a row',
        count: 4,
        isCat: false,
        cornerIcon: null
    },

    skip: {
        id: 'skip',
        name: 'Skip',
        emoji: '⏭️',
        color: '#4488ff',
        description: 'End your turn without drawing',
        count: 4,
        isCat: false,
        cornerIcon: null
    },

    favor: {
        id: 'favor',
        name: 'Favor',
        emoji: '🎁',
        color: '#ff44aa',
        description: 'Force any player to give you a card (they choose which)',
        count: 4,
        isCat: false,
        cornerIcon: null
    },

    shuffle: {
        id: 'shuffle',
        name: 'Shuffle',
        emoji: '🔀',
        color: '#8844ff',
        description: 'Shuffle the draw pile',
        count: 4,
        isCat: false,
        cornerIcon: null
    },

    see_the_future: {
        id: 'see_the_future',
        name: 'See the Future',
        emoji: '🔮',
        color: '#44aaaa',
        description: 'Peek at the top 3 cards of the draw pile',
        count: 5,
        isCat: false,
        cornerIcon: null
    },

    tacocat: {
        id: 'tacocat',
        name: 'Tacocat',
        emoji: '🌮',
        color: '#ffaa44',
        description: 'Cat card - use in combos',
        count: 4,
        isCat: true,
        cornerIcon: 'taco'
    },

    cattermelon: {
        id: 'cattermelon',
        name: 'Cattermelon',
        emoji: '🍉',
        color: '#44aa66',
        description: 'Cat card - use in combos',
        count: 4,
        isCat: true,
        cornerIcon: 'melon'
    },

    hairy_potato_cat: {
        id: 'hairy_potato_cat',
        name: 'Hairy Potato Cat',
        emoji: '🥔',
        color: '#bb8844',
        description: 'Cat card - use in combos',
        count: 4,
        isCat: true,
        cornerIcon: 'potato'
    },

    beard_cat: {
        id: 'beard_cat',
        name: 'Beard Cat',
        emoji: '🧔',
        color: '#886644',
        description: 'Cat card - use in combos',
        count: 4,
        isCat: true,
        cornerIcon: 'beard'
    },

    rainbow_cat: {
        id: 'rainbow_cat',
        name: 'Rainbow-Ralphing Cat',
        emoji: '🌈',
        color: '#ff44ff',
        description: 'Cat card - use in combos',
        count: 4,
        isCat: true,
        cornerIcon: 'rainbow'
    }
};

const DECK_COMPOSITION = [
    {type: 'exploding_kitten', count: 4},
    {type: 'defuse', count: 6},
    {type: 'nope', count: 5},
    {type: 'attack', count: 4},
    {type: 'skip', count: 4},
    {type: 'favor', count: 4},
    {type: 'shuffle', count: 4},
    {type: 'see_the_future', count: 5},
    {type: 'tacocat', count: 4},
    {type: 'cattermelon', count: 4},
    {type: 'hairy_potato_cat', count: 4},
    {type: 'beard_cat', count: 4},
    {type: 'rainbow_cat', count: 4}
];

const COMBO_TYPES = {
    two_of_a_kind: {
        id: 'two_of_a_kind',
        name: 'Two of a Kind',
        requirement: 'Two cards with the same corner icon',
        description: 'Steal 1 random card from any player',
        cardsRequired: 2,
        action: 'steal_random'
    },

    three_of_a_kind: {
        id: 'three_of_a_kind',
        name: 'Three of a Kind',
        requirement: 'Three cards with the same corner icon',
        description: 'Name a card type - steal it if target has it',
        cardsRequired: 3,
        action: 'steal_named'
    },

    five_different: {
        id: 'five_different',
        name: 'Five Different Cards',
        requirement: 'Five cards with different corner icons',
        description: 'Search the discard pile and take any 1 card',
        cardsRequired: 5,
        action: 'pick_from_discard'
    }
};

const GAME_CONFIG = {
    MIN_PLAYERS: 2,
    MAX_PLAYERS: 5,
    STARTING_HAND_SIZE: 8,
    STARTING_DEFUSES: 1,

    ATTACK_TURNS_PER_CARD: 2,
    BASE_DRAW_COUNT: 1,

    PEEK_CARD_COUNT: 3,

    NOPE_WINDOW_DURATION_MS: 5000,

    PHASES: {
        SETUP: 'setup',
        ACTIVE: 'active',
        NOPE_WINDOW: 'nope-window',
        DEFUSE_PLACEMENT: 'defuse-placement',
        PEEK: 'peek',
        GAME_OVER: 'game-over'
    },

    DEBUG: false,

    ACTIONS: {
        PLAY_CARD: 'play_card',
        DRAW_CARD: 'draw_card',
        PLAY_COMBO: 'play_combo',
        PLAY_NOPE: 'play_nope'
    }
};

function debug() {
    if (GAME_CONFIG && GAME_CONFIG.DEBUG) {
        console.log.apply(console, arguments);
    }
}

function validateDeckComposition() {
    const total = DECK_COMPOSITION.reduce((sum, item) => sum + item.count, 0);
    if (total !== 56) {
        console.warn(`[Module 1] Deck composition total is ${total}, expected 56`);
    }
}

function validateCardTypes() {
    DECK_COMPOSITION.forEach((item) => {
        if (!CARD_TYPES[item.type]) {
            console.warn(`[Module 1] Referenced card type not found: ${item.type}`);
        }
    });
}

validateDeckComposition();
validateCardTypes();

export {CARD_TYPES, DECK_COMPOSITION, COMBO_TYPES, GAME_CONFIG, debug};
