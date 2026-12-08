/**
 * Unit test for Issue #31: Hot-seat Nope flow may conflict with AI Nope scheduling
 *
 * Tests that scheduleAINopeChecks() (called via openNopeWindow/playNope) does NOT
 * auto-close the nope window when there are no alive AI players.
 *
 * In hot-seat mode, HotSeat module manages the nope window lifecycle. The AI
 * scheduling logic should not set auto-close timeouts that could race with
 * HotSeat's pass-screen flow.
 *
 * Run: node test/test-issue-31.js
 */

(async function () {
    'use strict';

    // ========== MOCK ENVIRONMENT ==========

    global.window = {
        debug: function () {}
    };

    // Mock GAME_CONFIG
    global.window.GAME_CONFIG = {
        NOPE_WINDOW_MS: 5000,
        PEEK_COUNT: 3,
        TURNS_PER_ATTACK: 2,
        DEBUG: false
    };

    // Track whether the nope window was closed via GameState.setState({activeModal: null})
    let nopeWindowClosed = false;

    // Mock TurnEngine
    global.window.TurnEngine = {
        openNopeWindow: function () {},
        closeNopeWindow: function () {},
        setTurnPhase: function () {},
        isNopeWindowActive: function () {
            return !nopeWindowClosed;
        }
    };

    // Mock GameState
    let mockState = {
        players: [],
        drawPile: [],
        discardPile: [],
        activeModal: null,
        modalData: {},
        turnPhase: 'action'
    };

    global.window.GameState = {
        getState: function () {
            return mockState;
        },
        setState: function (partial) {
            Object.keys(partial).forEach(function (k) {
                mockState[k] = partial[k];
            });
            // Detect nope window closure
            if (
                Object.prototype.hasOwnProperty.call(partial, 'activeModal') &&
                partial.activeModal === null
            ) {
                nopeWindowClosed = true;
            }
        },
        mutate: function (fn) {
            fn(mockState);
        },
        logAction: function () {}
    };

    // Mock Player
    global.window.Player = {
        getPlayerById: function (id) {
            return mockState.players[id];
        },
        findCardInHand: function (playerId, type) {
            const player = mockState.players[playerId];
            if (!player) return null;
            return (
                player.hand.find(function (c) {
                    return c.type === type;
                }) || null
            );
        },
        removeCardFromHand: function (playerId, instanceId) {
            const player = mockState.players[playerId];
            if (!player) return null;
            const idx = player.hand.findIndex(function (c) {
                return c.instanceId === instanceId;
            });
            if (idx === -1) return null;
            return player.hand.splice(idx, 1)[0];
        },
        getAlivePlayers: function () {
            return mockState.players.filter(function (p) {
                return p.isAlive;
            });
        },
        getOtherAlivePlayers: function (excludeId) {
            return mockState.players.filter(function (p) {
                return p.isAlive && p.id !== excludeId;
            });
        }
    };

    // Mock AI — present but will find no AI players
    global.window.AI = {
        getAINopeDecision: function () {
            return false;
        }
    };

    // Load the nope module
    require('../js/modules/08-nope.js');

    // ========== HELPERS ==========

    function makeCard(type, instanceId) {
        return {
            instanceId: instanceId,
            type: type,
            emoji: '?',
            name: type,
            cornerIcon: null
        };
    }

    function makeHumanPlayer(id, name, hand) {
        return {
            id: id,
            name: name,
            isAI: false,
            isHuman: true,
            isAlive: true,
            hand: hand,
            stats: {}
        };
    }

    function makeAIPlayer(id, name, hand) {
        return {
            id: id,
            name: name,
            isAI: true,
            isHuman: false,
            isAlive: true,
            hand: hand,
            stats: {}
        };
    }

    function resetState(players) {
        nopeWindowClosed = false;
        mockState = {
            players: players,
            drawPile: [],
            discardPile: [],
            activeModal: null,
            modalData: {},
            turnPhase: 'action'
        };
    }

    // ========== TEST RUNNER ==========

    let passed = 0;
    let failed = 0;

    async function test(name, fn) {
        try {
            await fn();
            console.log('  \x1b[32m\u2705 PASS\x1b[0m ' + name);
            passed++;
        } catch (e) {
            console.log('  \x1b[31m\u274c FAIL\x1b[0m ' + name);
            console.log('         ' + e.message);
            failed++;
        }
    }

    function assert(condition, message) {
        if (!condition) throw new Error(message);
    }

    function sleep(ms) {
        return new Promise(function (resolve) {
            setTimeout(resolve, ms);
        });
    }

    // ========== TESTS ==========

    console.log('\n' + '='.repeat(60));
    console.log('Issue #31: Hot-seat Nope — no AI scheduling without AI players');
    console.log('='.repeat(60) + '\n');

    // TEST 1: Hot-seat mode — openNopeWindow should NOT auto-close when
    // no players are eligible (no AI players exist, no humans have nope cards)
    await test('hot-seat: nope window does NOT auto-close after 500ms when no AI players exist', async function () {
        resetState([
            makeHumanPlayer(0, 'Alice', [makeCard('skip', 's1')]),
            makeHumanPlayer(1, 'Bob', [makeCard('attack', 'a1')])
        ]);

        // No one has a nope card — no one is eligible
        global.window.Nope.openNopeWindow({
            resolver: function () {},
            type: 'card',
            cardType: 'skip',
            cards: [makeCard('skip', 's1')],
            playerId: 0,
            description: 'Alice plays Skip'
        });

        assert(!nopeWindowClosed, 'nope window should be open immediately after openNopeWindow');

        // Wait beyond the 500ms auto-close threshold
        await sleep(700);

        assert(
            !nopeWindowClosed,
            'nope window should NOT auto-close after 700ms in hot-seat mode (no AI players)'
        );
    });

    // TEST 2: Hot-seat mode — after playNope, nope window should NOT auto-close
    await test('hot-seat: nope window does NOT auto-close after playNope with no AI players', async function () {
        resetState([
            makeHumanPlayer(0, 'Alice', [makeCard('skip', 's1')]),
            makeHumanPlayer(1, 'Bob', [makeCard('nope', 'n1')])
        ]);

        global.window.Nope.openNopeWindow({
            resolver: function () {},
            type: 'card',
            cardType: 'skip',
            cards: [makeCard('skip', 's1')],
            playerId: 0,
            description: 'Alice plays Skip'
        });

        // Bob nopes
        const result = global.window.Nope.playNope(1);
        assert(result === true, 'playNope should succeed');

        // After nope, no one else can nope (Alice can't nope own action, Bob used his nope)
        await sleep(700);

        assert(
            !nopeWindowClosed,
            'nope window should NOT auto-close after playNope in hot-seat mode'
        );
    });

    // TEST 3: AI mode — auto-close SHOULD still work when no one is eligible
    await test('AI mode: nope window DOES auto-close when no players eligible (AI players exist but have no nope cards)', async function () {
        resetState([
            makeHumanPlayer(0, 'Alice', [makeCard('skip', 's1')]),
            makeAIPlayer(1, 'Bob', [makeCard('attack', 'a1')]) // AI player, no nope card
        ]);

        global.window.Nope.openNopeWindow({
            resolver: function () {},
            type: 'card',
            cardType: 'skip',
            cards: [makeCard('skip', 's1')],
            playerId: 0,
            description: 'Alice plays Skip'
        });

        assert(!nopeWindowClosed, 'nope window should be open initially');

        // Wait beyond auto-close threshold — AI mode should auto-close
        await sleep(700);

        assert(
            nopeWindowClosed,
            'nope window SHOULD auto-close in AI mode when no one is eligible'
        );
    });

    // ========== RESULTS ==========

    console.log('\n' + '-'.repeat(60));
    console.log('Results: ' + passed + ' passed, ' + failed + ' failed');
    console.log('-'.repeat(60) + '\n');

    if (failed > 0) {
        process.exit(1);
    }
})();
