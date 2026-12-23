/**
 * Issue #149 — the defuse action log must never reveal the Exploding Kitten's
 * hidden deck position.
 *
 * These tests drive the real human defuse-resolution path (`Events.handleDefusePlace`
 * in js/modules/12-events.js) through the real UI renderer's defuse slider and the
 * real TurnEngine placement, and assert the logged `DEFUSED` description carries no
 * position information. The secondary debug() line in
 * `TurnEngine.placeExplodingKitten` is covered too.
 */

import {describe, it, expect, beforeEach, afterEach, vi} from 'vitest';
import {GAME_CONFIG, GameState, Player, TurnEngine, makeCard} from './setup.js';
import {UIRenderer} from '../../js/modules/10-ui-renderer.js';
import {Events} from '../../js/modules/12-events.js';

// --- Minimal fake DOM -------------------------------------------------------
// The real 10-ui-renderer needs a DOM to build the defuse slider; this stub is
// just rich enough for that render path. It deliberately stays generic.

let createdElements = [];
let elementCache = new Map();

function makeStubElement() {
    const classes = new Set();
    return {
        id: '',
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        innerHTML: '',
        className: '',
        disabled: false,
        children: [],
        classList: {
            add(...names) {
                names.forEach((name) => classes.add(name));
            },
            remove(...names) {
                names.forEach((name) => classes.delete(name));
            },
            contains(name) {
                return classes.has(name);
            },
            toggle(name) {
                if (classes.has(name)) {
                    classes.delete(name);
                    return false;
                }
                classes.add(name);
                return true;
            }
        },
        addEventListener() {},
        removeEventListener() {},
        setAttribute() {},
        removeAttribute() {},
        getAttribute() {
            return null;
        },
        appendChild(child) {
            this.children.push(child);
            return child;
        },
        removeChild(child) {
            return child;
        },
        remove() {},
        querySelector() {
            return null;
        },
        querySelectorAll() {
            return [];
        },
        getBoundingClientRect() {
            return {width: 100, height: 100, top: 0, left: 0};
        },
        closest() {
            return null;
        },
        focus() {},
        click() {}
    };
}

function installFakeDom() {
    createdElements = [];
    elementCache = new Map();
    global.document = {
        getElementById(id) {
            if (!elementCache.has(id)) {
                const element = makeStubElement();
                element.id = id;
                elementCache.set(id, element);
            }
            return elementCache.get(id);
        },
        createElement() {
            const element = makeStubElement();
            createdElements.push(element);
            return element;
        },
        querySelector() {
            return null;
        },
        querySelectorAll() {
            return [];
        },
        addEventListener() {},
        body: makeStubElement(),
        documentElement: makeStubElement()
    };
}

function uninstallFakeDom() {
    delete global.document;
    createdElements = [];
    elementCache = new Map();
}

function findDefuseSlider() {
    for (let i = createdElements.length - 1; i >= 0; i -= 1) {
        if (createdElements[i].id === 'defuse-position-slider') {
            return createdElements[i];
        }
    }
    return null;
}

// --- Scenario helpers -------------------------------------------------------

function setupHumanDefuseScenario(deckSize, position) {
    GameState.reset();

    const human = Player.createPlayer(0, 'Alice', false);
    const otherHuman = Player.createPlayer(1, 'Bob', false);
    GameState.mutate((state) => {
        state.players.push(human, otherHuman);
        state.currentPlayerIndex = 0;
    });

    const drawPile = [];
    for (let i = 0; i < deckSize; i += 1) {
        drawPile.push(makeCard('tacocat', i + 1));
    }
    const ekCard = makeCard('exploding_kitten', 1);
    GameState.mutate((state) => {
        state.drawPile = drawPile;
        state.activeModal = 'defuse-modal';
        state.modalData = {playerId: 0, ekCard: ekCard, defuseCard: null};
    });

    Player.addCardToHand(0, makeCard('defuse', 1));

    UIRenderer.init();
    UIRenderer.forceRender();

    const slider = findDefuseSlider();
    expect(slider, 'defuse modal should render a position slider').not.toBeNull();
    slider.value = String(position);

    return {ekCard};
}

function defusedLogEntries() {
    return GameState.getState().actionLog.filter((entry) => entry.type === 'DEFUSED');
}

// --- Tests ------------------------------------------------------------------

describe('Issue #149 — defuse action log does not leak the deck position', () => {
    beforeEach(() => {
        installFakeDom();
    });

    afterEach(() => {
        uninstallFakeDom();
        vi.restoreAllMocks();
    });

    it('logs position-free wording for the human defuse path', () => {
        const {ekCard} = setupHumanDefuseScenario(8, 5);

        Events.handleDefusePlace();

        const entries = defusedLogEntries();
        expect(entries).toHaveLength(1);

        const description = entries[0].description;
        expect(description).toBe('Alice defused the Exploding Kitten');
        expect(description).not.toMatch(/position/i);
        expect(description).not.toMatch(/\d/);
        expect(description).not.toContain(String(ekCard.instanceId));
    });

    it('still places the Exploding Kitten at the chosen position', () => {
        const {ekCard} = setupHumanDefuseScenario(8, 5);

        Events.handleDefusePlace();

        const state = GameState.getState();
        expect(state.drawPile).toHaveLength(9);
        // Issue #150: position counts from the top (array end = top), so 5
        // cards down from the top of a 9-card pile is index 9 - 5 - 1 = 3.
        expect(state.drawPile[3].instanceId).toBe(ekCard.instanceId);
    });

    it('does not print the deck position in placeExplodingKitten debug logs', () => {
        GameState.reset();
        const drawPile = [];
        for (let i = 0; i < 8; i += 1) {
            drawPile.push(makeCard('tacocat', i + 1));
        }
        GameState.mutate((state) => {
            state.drawPile = drawPile;
        });

        const ekCard = makeCard('exploding_kitten', 1);
        const logged = [];
        vi.spyOn(console, 'log').mockImplementation((...args) => {
            logged.push(args.join(' '));
        });

        const previousDebug = GAME_CONFIG.DEBUG;
        GAME_CONFIG.DEBUG = true;
        try {
            TurnEngine.placeExplodingKitten(ekCard, 5);
        } finally {
            GAME_CONFIG.DEBUG = previousDebug;
        }

        expect(logged.length).toBeGreaterThan(0);
        // Strip the module tag ("[Module 5]") so the digit check targets the message.
        const output = logged.join('\n').replace(/\[Module 5\]\s*/g, '');
        expect(output).not.toMatch(/position/i);
        expect(output).not.toMatch(/\d/);
    });
});
