// M2: Online multiplayer — server-hosted play over Socket.IO.
// Boots the real game server (packages/server) and drives two independent
// browser contexts through a full host/join/start/draw cycle, asserting
// that each player's view is properly redacted (no hidden information leak).

const {test, expect} = require('@playwright/test');
const {spawn} = require('child_process');
const path = require('path');

const ONLINE_PORT = 8098;
const ONLINE_URL = `http://localhost:${ONLINE_PORT}`;

let serverProcess = null;

test.beforeAll(async () => {
    serverProcess = spawn('node', ['packages/server/src/index.js'], {
        cwd: path.resolve(__dirname, '../..'),
        env: {...process.env, PORT: String(ONLINE_PORT)},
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

    // Host
    await pageA.locator('#online-name').fill(nameA);
    await pageA.locator('#online-host-btn').click();
    await pageA.waitForFunction(() =>
        /Room code: [A-Z2-9]{4}/.test(document.getElementById('online-room').textContent)
    );
    const code = (await pageA.locator('#online-room').textContent()).match(/([A-Z2-9]{4})/)[1];

    // Join
    await pageB.locator('#online-name').fill(nameB);
    await pageB.locator('#online-join-code').fill(code);
    await pageB.locator('#online-join-btn').click();

    // Both see two players in the lobby
    for (const page of [pageA, pageB]) {
        await page.waitForFunction(
            () => document.querySelectorAll('#online-players .online-player').length === 2
        );
    }

    // Host starts
    await pageA.locator('#online-start-btn').click();
    for (const page of [pageA, pageB]) {
        await page.waitForSelector('#game-screen.screen--active');
    }

    return {pageA, pageB, code};
}

test.describe('Online Multiplayer (M2)', () => {
    test('server serves the game page and socket.io client', async ({page}) => {
        const response = await page.goto(ONLINE_URL + '/');
        expect(response.status()).toBe(200);
        await page.waitForSelector('#setup-screen.screen--active');
        // Socket.IO client is lazy-loaded — no 404 on a plain static host
        expect(await page.evaluate(() => typeof window.io)).toBe('undefined');
        // Clicking Host fetches it from the game server
        await page.locator('[data-mode="online"]').click();
        await page.locator('#online-name').fill('Loader');
        await page.locator('#online-host-btn').click();
        await page.waitForFunction(() => typeof window.io === 'function');
    });

    test('two players: host, join, start — hidden information stays hidden', async ({browser}) => {
        const contextA = await browser.newContext();
        const contextB = await browser.newContext();
        const {pageA, pageB} = await hostAndJoin(contextA, contextB);

        // Both players received a seat and a real hand of their own
        for (const page of [pageA, pageB]) {
            const state = await page.evaluate(() => window.GameState.getState());
            expect(state.gamePhase).toBe('active');
            expect(state.players).toHaveLength(2);
            const me = state.players.find((p) => p.hand.some((c) => c.type !== 'hidden'));
            expect(me.hand).toHaveLength(8); // 7 dealt + 1 defuse
            expect(me.hand.every((c) => c.type !== 'hidden')).toBe(true);
        }

        // Opponent hands are redacted to inert placeholders
        const viewA = await pageA.evaluate(() => window.GameState.getState());
        const hiddenToA = viewA.players.find((p) => p.hand.every((c) => c.type === 'hidden'));
        expect(hiddenToA.hand).toHaveLength(8);
        expect(hiddenToA.hand.every((c) => c.instanceId.startsWith('hidden-'))).toBe(true);

        const viewB = await pageB.evaluate(() => window.GameState.getState());
        const hiddenToB = viewB.players.find((p) => p.hand.every((c) => c.type === 'hidden'));
        expect(hiddenToB.hand).toHaveLength(8);

        // Deck order never leaves the server — the view only carries dummies
        for (const view of [viewA, viewB]) {
            expect(view.drawPile.length).toBeGreaterThan(10);
            expect(view.drawPile.every((c) => c.instanceId.startsWith('hidden-'))).toBe(true);
        }

        await contextA.close();
        await contextB.close();
    });

    test('turn passes between players over the wire', async ({browser}) => {
        const contextA = await browser.newContext();
        const contextB = await browser.newContext();
        const {pageA, pageB} = await hostAndJoin(contextA, contextB);

        const first = await pageA.evaluate(() => window.GameState.getState().currentPlayerIndex);
        const pages = [pageA, pageB];
        const activePage = pages[first];
        const otherPage = pages[1 - first];

        // Both clients agree on whose turn it is
        expect(await otherPage.evaluate(() => window.GameState.getState().currentPlayerIndex)).toBe(
            first
        );

        // The active player's draw button is enabled, the other player's is not
        await expect(activePage.locator('#draw-btn')).toBeEnabled();
        await expect(otherPage.locator('#draw-btn')).toBeDisabled();

        // Active player draws — turn rotates to the other player on BOTH clients.
        // First-draw outcomes: normal card (hand 8→9) or EK (defuse modal —
        // every starting hand contains a Defuse, so death can't happen here).
        await activePage.locator('#draw-btn').click();
        await activePage.waitForFunction((id) => {
            const s = window.GameState.getState();
            return s.players[id].hand.length === 9 || s.activeModal === 'defuse-modal';
        }, first);
        const handAfter = await activePage.evaluate(
            (id) => window.GameState.getState().players[id].hand.length,
            first
        );
        const phase = await activePage.evaluate(() => window.GameState.getState().activeModal);

        if (phase !== 'defuse-modal') {
            expect(handAfter).toBe(9);
            await otherPage.waitForFunction(
                (id) => window.GameState.getState().currentPlayerIndex === id,
                1 - first
            );
            expect(
                await activePage.evaluate(() => window.GameState.getState().currentPlayerIndex)
            ).toBe(1 - first);
            // Turn indicator flipped for both clients
            await expect(otherPage.locator('#draw-btn')).toBeEnabled();
            await expect(activePage.locator('#draw-btn')).toBeDisabled();
        }

        await contextA.close();
        await contextB.close();
    });

    test('rejected intent: playing out of turn does nothing', async ({browser}) => {
        const contextA = await browser.newContext();
        const contextB = await browser.newContext();
        const {pageA, pageB} = await hostAndJoin(contextA, contextB);

        const first = await pageA.evaluate(() => window.GameState.getState().currentPlayerIndex);
        if (first === 0) {
            // pageA is the current player; have pageB (not their turn) try to draw
            const stateBefore = await pageB.evaluate(() =>
                JSON.stringify(window.GameState.getState())
            );
            await pageB
                .locator('#draw-btn')
                .click({force: true})
                .catch(() => {});
            await pageB.waitForTimeout(300);
            const stateAfter = await pageB.evaluate(() =>
                JSON.stringify(window.GameState.getState())
            );
            expect(stateAfter).toBe(stateBefore);
        } else {
            // symmetrical check with pageA
            const stateBefore = await pageA.evaluate(() =>
                JSON.stringify(window.GameState.getState())
            );
            await pageA
                .locator('#draw-btn')
                .click({force: true})
                .catch(() => {});
            await pageA.waitForTimeout(300);
            const stateAfter = await pageA.evaluate(() =>
                JSON.stringify(window.GameState.getState())
            );
            expect(stateAfter).toBe(stateBefore);
        }

        await contextA.close();
        await contextB.close();
    });
});
