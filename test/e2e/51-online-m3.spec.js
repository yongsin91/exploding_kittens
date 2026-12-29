// M3-A: Online nope windows — server-authoritative timing.
//
// Boots the real game server with the E2E deal-control intents enabled and
// drives two independent browser contexts through the nope lifecycle:
// nope cancels the action, expiry lets it proceed, declining lets it proceed
// immediately, out-of-window nopes are rejected, and direct Nope-card play
// works as a normal (non-cancelling) action.

const {test, expect} = require('@playwright/test');
const {spawn} = require('child_process');
const path = require('path');

const ONLINE_PORT = 8099;
const ONLINE_URL = `http://localhost:${ONLINE_PORT}`;

let serverProcess = null;

test.beforeAll(async () => {
    serverProcess = spawn('node', ['packages/server/src/index.js'], {
        cwd: path.resolve(__dirname, '../..'),
        env: {...process.env, PORT: String(ONLINE_PORT), EK_E2E: '1'},
        stdio: 'pipe'
    });

    for (let attempt = 0; attempt < 50; attempt++) {
        try {
            const res = await fetch(`${ONLINE_URL}/`);
            if (res.ok) return;
        } catch {
            // not up yet
        }
        await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error('game server did not start on port ' + ONLINE_PORT);
});

test.afterAll(async () => {
    if (serverProcess) {
        serverProcess.kill();
        serverProcess = null;
    }
});

async function hostAndJoin(contextA, contextB, nameA = 'Alice', nameB = 'Bob') {
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    for (const page of [pageA, pageB]) {
        await page.goto(ONLINE_URL);
        await page.waitForSelector('#setup-screen.screen--active');
        await page.locator('[data-mode="online"]').click();
        await page.waitForSelector('#online-panel:not(.hidden)');
    }

    await pageA.locator('#online-name').fill(nameA);
    await pageA.locator('#online-host-btn').click();
    await pageA.waitForFunction(() =>
        /Room code: [A-Z2-9]{4}/.test(document.getElementById('online-room').textContent)
    );
    const code = (await pageA.locator('#online-room').textContent()).match(/([A-Z2-9]{4})/)[1];

    await pageB.locator('#online-name').fill(nameB);
    await pageB.locator('#online-join-code').fill(code);
    await pageB.locator('#online-join-btn').click();

    for (const page of [pageA, pageB]) {
        await page.waitForFunction(
            () => document.querySelectorAll('#online-players .online-player').length === 2
        );
    }

    await pageA.locator('#online-start-btn').click();
    for (const page of [pageA, pageB]) {
        await page.waitForSelector('#game-screen.screen--active');
    }

    return {pageA, pageB, code};
}

async function send(page, type, payload = {}) {
    await page.evaluate(({type, payload}) => window.OnlineClient.sendIntent(type, payload), {
        type,
        payload
    });
}

async function currentPlayer(page) {
    return page.evaluate(() => window.GameState.getState().currentPlayerIndex);
}

// Make `wanted` the active seat without ever drawing an unknown card: if the
// other seat is first, stack a Skip on top and let them draw it.
async function ensureTurn({pageA, pageB}, wanted) {
    if ((await currentPlayer(pageA)) === wanted) return;

    await send(pageA, 'e2e-stack-deck', {types: ['skip', 'skip', 'skip', 'defuse']});
    const other = wanted === 0 ? pageB : pageA;
    await other.locator('#draw-btn').click();
    await pageA.waitForFunction(
        (id) => window.GameState.getState().currentPlayerIndex === id,
        wanted
    );
}

async function seed(hostPage, {clear = [], give = []}) {
    for (const playerId of clear) {
        await send(hostPage, 'e2e-clear-hand', {playerId});
    }
    for (const {playerId, type} of give) {
        await send(hostPage, 'e2e-give', {playerId, cardType: type});
    }
}

async function setupScenario(browser, {aCard, bCard}) {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const {pageA, pageB} = await hostAndJoin(contextA, contextB);

    await ensureTurn({pageA, pageB}, 0);
    await seed(pageA, {
        clear: [0, 1],
        give: [
            {playerId: 0, type: aCard},
            {playerId: 1, type: bCard}
        ]
    });
    // Wait until both clients see the exact seeded hands.
    for (const page of [pageA, pageB]) {
        await page.waitForFunction(() => {
            const s = window.GameState.getState();
            return s.players[0].hand.length === 1 && s.players[1].hand.length === 1;
        });
    }

    return {contextA, contextB, pageA, pageB};
}

async function playCard(page, type) {
    await page.locator(`#player-hand .card[data-card-type="${type}"]`).first().click();
}

test.describe('Online nope windows (M3-A)', () => {
    test('a nope cancels an attack for both players', async ({browser}) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCard: 'attack',
            bCard: 'nope'
        });

        try {
            await playCard(pageA, 'attack');

            // Window opens on BOTH clients with a live countdown.
            for (const page of [pageA, pageB]) {
                await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/);
                await expect(page.locator('#nope-countdown')).toBeVisible();
            }

            // B (the only eligible player) nopes; the stack shows CANCELLED.
            await expect(pageB.locator('#nope-yes-btn')).toBeEnabled();
            await pageB.locator('#nope-yes-btn').click();

            for (const page of [pageA, pageB]) {
                await expect(page.locator('#nope-title')).toContainText('CANCELLED');
            }

            // After the server window expires the attack is cancelled: A keeps
            // the turn, no attack turns are pending and B's nope is consumed.
            for (const page of [pageA, pageB]) {
                await page.waitForFunction(() => {
                    const s = window.GameState.getState();
                    return (
                        s.activeModal === null &&
                        s.actionLog.some((e) => /Action cancelled/.test(e.description || ''))
                    );
                });
                const state = await page.evaluate(() => window.GameState.getState());
                expect(state.currentPlayerIndex).toBe(0);
                expect(state.attackTurnsRemaining).toBe(0);
                expect(state.players[1].hand.some((c) => c.type === 'nope')).toBe(false);
            }
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('window expiry lets the action proceed', async ({browser}) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCard: 'skip',
            bCard: 'nope'
        });

        try {
            await playCard(pageA, 'skip');

            for (const page of [pageA, pageB]) {
                await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/);
                // Countdown was rendered from the server's deadline.
                await expect(page.locator('#nope-countdown')).toContainText(/\d+s/);
            }

            // Nobody nopes — after ~5s the window closes and Skip resolves,
            // passing the turn to B on both clients.
            for (const page of [pageA, pageB]) {
                await page.waitForFunction(
                    () => {
                        const s = window.GameState.getState();
                        return s.currentPlayerIndex === 1 && s.activeModal === null;
                    },
                    null,
                    {timeout: 10000}
                );
                await expect(page.locator('#nope-modal')).not.toHaveClass(/modal--active/);
            }
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('"Let it happen" (decline) closes the window and resolves immediately', async ({
        browser
    }) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCard: 'skip',
            bCard: 'nope'
        });

        try {
            await playCard(pageA, 'skip');
            await expect(pageB.locator('#nope-modal')).toHaveClass(/modal--active/);

            await pageB.locator('#nope-no-btn').click();

            for (const page of [pageA, pageB]) {
                await page.waitForFunction(
                    () => {
                        const s = window.GameState.getState();
                        return s.currentPlayerIndex === 1 && s.activeModal === null;
                    },
                    null,
                    {timeout: 5000}
                );
            }

            // The nope card was NOT consumed by declining.
            const stateB = await pageB.evaluate(() => window.GameState.getState());
            expect(stateB.players[1].hand.some((c) => c.type === 'nope')).toBe(true);
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('a nope intent after the window closed is rejected', async ({browser}) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCard: 'skip',
            bCard: 'nope'
        });

        try {
            await playCard(pageA, 'skip');
            await expect(pageB.locator('#nope-modal')).toHaveClass(/modal--active/);
            await pageB.locator('#nope-no-btn').click();

            await pageB.waitForFunction(() => window.GameState.getState().activeModal === null);
            const before = await pageB.evaluate(() => JSON.stringify(window.GameState.getState()));

            await send(pageB, 'nope', {wantNope: true});
            await pageB.waitForTimeout(500);

            const after = await pageB.evaluate(() => JSON.stringify(window.GameState.getState()));
            expect(after).toBe(before);
            const status = await pageB.evaluate(
                () => document.getElementById('online-status').textContent
            );
            expect(status).toContain('No nope window open.');
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('playing a nope card directly is accepted and does not change the turn', async ({
        browser
    }) => {
        const {contextA, contextB, pageA} = await setupScenario(browser, {
            aCard: 'nope',
            bCard: 'defuse'
        });

        try {
            await playCard(pageA, 'nope');

            await pageA.waitForFunction(() => {
                const s = window.GameState.getState();
                return (
                    s.discardPile.some((c) => c.type === 'nope') && s.players[0].hand.length === 0
                );
            });

            const state = await pageA.evaluate(() => window.GameState.getState());
            expect(state.currentPlayerIndex).toBe(0);
            expect(state.turnPhase).toBe('action');
            expect(state.activeModal).toBe(null);
            expect(state.players[0].hand).toHaveLength(0);
            expect(state.discardPile.some((c) => c.type === 'nope')).toBe(true);
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });
});
