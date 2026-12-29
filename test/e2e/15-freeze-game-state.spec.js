// E2E test — verify getState() returns a frozen clone in dev mode (issue #10)
const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn} = require('./helpers');

// GAME_CONFIG is Object.freeze'd at load time, so we replace the whole
// window.GAME_CONFIG with a shallow copy that has DEBUG=true.
async function enableDebugMode(page) {
    await page.evaluate(() => {
        window.GAME_CONFIG = Object.assign({}, window.GAME_CONFIG, {DEBUG: true});
    });
}

test('getState() returns live object in production (DEBUG=false)', async ({page}) => {
    await gotoGame(page);
    await startGame(page, {playerCount: 2});
    await waitForHumanTurn(page);

    const isFrozen = await page.evaluate(() => Object.isFrozen(window.GameState.getState()));
    expect(isFrozen).toBe(false);
});

test('getState() returns frozen clone in dev mode (DEBUG=true)', async ({page}) => {
    await gotoGame(page);
    await enableDebugMode(page);
    await startGame(page, {playerCount: 2});
    await waitForHumanTurn(page);

    const result = await page.evaluate(() => {
        const state = window.GameState.getState();
        return {
            isFrozen: Object.isFrozen(state),
            playersFrozen: Object.isFrozen(state.players),
            drawPileFrozen: Object.isFrozen(state.drawPile),
            modalDataFrozen: Object.isFrozen(state.modalData),
            currentPlayerIndex: state.currentPlayerIndex,
            playerCount: state.players.length,
            drawPileLength: state.drawPile.length
        };
    });

    expect(result.isFrozen).toBe(true);
    expect(result.playersFrozen).toBe(true);
    expect(result.drawPileFrozen).toBe(true);
    expect(result.modalDataFrozen).toBe(true);
    // Reads still work on the frozen clone
    expect(result.playerCount).toBe(2);
    expect(result.drawPileLength).toBeGreaterThan(0);
});

test('mutate() still works in dev mode (live object is not frozen)', async ({page}) => {
    await gotoGame(page);
    await enableDebugMode(page);
    await startGame(page, {playerCount: 2});
    await waitForHumanTurn(page);

    const result = await page.evaluate(() => {
        // mutate should succeed — it operates on the live (unfrozen) object
        const ok = window.GameState.mutate(function (s) {
            s.turnPhase = 'draw';
        });
        // Verify the change is visible through a fresh getState() call
        const newPhase = window.GameState.getState().turnPhase;
        return {mutateSucceeded: ok, newPhase};
    });

    expect(result.mutateSucceeded).toBe(true);
    expect(result.newPhase).toBe('draw');
});

test('direct mutation of getState() result throws in dev mode (strict mode)', async ({page}) => {
    await gotoGame(page);
    await enableDebugMode(page);
    await startGame(page, {playerCount: 2});
    await waitForHumanTurn(page);

    // Assigning to a frozen property only throws in strict mode.
    // We wrap the assignment in a strict-mode function to verify it throws.
    const threw = await page.evaluate(() => {
        try {
            const state = window.GameState.getState();
            // eslint-disable-next-line no-new-func
            Function('state', "'use strict'; state.currentPlayerIndex = 999;")(state);
            return false; // did not throw
        } catch (e) {
            return e instanceof TypeError;
        }
    });
    expect(threw).toBe(true);
});

test('getState() frozen clone is a snapshot, not the live object (dev mode)', async ({page}) => {
    await gotoGame(page);
    await enableDebugMode(page);
    await startGame(page, {playerCount: 2});
    await waitForHumanTurn(page);

    const result = await page.evaluate(() => {
        const snapshot = window.GameState.getState();
        const snapshotRef = snapshot;
        // Mutate the live state
        window.GameState.mutate(function (s) {
            s.turnPhase = 'resolve';
        });
        // The snapshot should still reflect the old value (it's a clone)
        return {
            snapshotTurnPhase: snapshotRef.turnPhase,
            liveTurnPhase: window.GameState.getState().turnPhase,
            sameRef: snapshotRef === window.GameState.getState()
        };
    });

    expect(result.sameRef).toBe(false);
    expect(result.liveTurnPhase).toBe('resolve');
});
