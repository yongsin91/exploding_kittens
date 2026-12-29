// M4-A: Sessions, reconnect window, and AI seat fill.
//
// Boots the real game server with EK_E2E=1 and a short reconnect grace so the
// tests can observe both the in-window reconnect and the post-grace AI
// takeover. Each scenario drives real browser contexts through the socket
// protocol; the server stays authoritative throughout.

const {test, expect} = require('@playwright/test');
const {spawn} = require('child_process');
const path = require('path');

const ONLINE_PORT = 8102;
const ONLINE_URL = `http://localhost:${ONLINE_PORT}`;
const RECONNECT_MS = 3000;

let serverProcess = null;

test.beforeAll(async () => {
    serverProcess = spawn('node', ['packages/server/src/index.js'], {
        cwd: path.resolve(__dirname, '../..'),
        env: {
            ...process.env,
            PORT: String(ONLINE_PORT),
            EK_E2E: '1',
            EK_RECONNECT_MS: String(RECONNECT_MS)
        },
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

test.afterEach(async () => {
    // Every remaining human seat times out into AI and the room closes after
    // the grace window; wait it out so the next scenario can host cleanly.
    await new Promise((r) => setTimeout(r, RECONNECT_MS + 500));
});

test.afterAll(async () => {
    if (serverProcess) {
        serverProcess.kill();
        serverProcess = null;
    }
});

async function openOnline(page) {
    await page.goto(ONLINE_URL);
    await page.waitForSelector('#setup-screen.screen--active');
    await page.locator('[data-mode="online"]').click();
    await page.waitForSelector('#online-panel:not(.hidden)');
}

async function hostAndJoin(contextA, contextB, nameA = 'Alice', nameB = 'Bob') {
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    await openOnline(pageA);
    await openOnline(pageB);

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

async function waitForHands(page, aCount, bCount) {
    await page.waitForFunction(
        ({aCount, bCount}) => {
            const s = window.GameState.getState();
            return s.players[0].hand.length === aCount && s.players[1].hand.length === bCount;
        },
        {aCount, bCount}
    );
}

async function storedSession(page) {
    return page.evaluate(() => localStorage.getItem('ek-online-session'));
}

// A fresh context that carries the old context's localStorage, simulating a
// browser restart that keeps the session token.
async function contextWithStorage(browser, sourceContext) {
    const storageState = await sourceContext.storageState();
    return browser.newContext({storageState});
}

test.describe('Online sessions and AI seat fill (M4-A)', () => {
    test('a player rejoins within the grace window with their hand intact', async ({browser}) => {
        const contextA = await browser.newContext();
        const contextB = await browser.newContext();
        const {pageA, pageB} = await hostAndJoin(contextA, contextB);

        try {
            await ensureTurn({pageA, pageB}, 0);
            await seed(pageA, {
                clear: [0],
                give: [
                    {playerId: 0, type: 'skip'},
                    {playerId: 0, type: 'defuse'}
                ]
            });
            await waitForHands(
                pageA,
                2,
                await pageB.evaluate(() => window.GameState.getState().players[1].hand.length)
            );
            await pageA.waitForTimeout(1200);

            expect(await storedSession(pageA)).toBeTruthy();

            const contextA2 = await contextWithStorage(browser, contextA);
            const pageA2 = await contextA2.newPage();
            await openOnline(pageA2);
            await expect(pageA2.locator('#online-rejoin-btn')).toBeVisible();
            await expect(pageA2.locator('#online-rejoin-btn')).toContainText('Rejoin room');

            await contextA.close();
            await pageB.waitForTimeout(300);
            await pageA2.locator('#online-rejoin-btn').click();

            await pageA2.waitForSelector('#game-screen.screen--active');
            expect(await pageA2.evaluate(() => window.OnlineClient.isActive())).toBe(true);
            await pageA2.waitForFunction(() => {
                const me = window.GameState.getState().players[0];
                return (
                    me.hand.length === 2 &&
                    me.hand.some((c) => c.type === 'skip') &&
                    me.hand.some((c) => c.type === 'defuse')
                );
            });

            // The surviving client agrees the rejoin restored the same room.
            await expect(pageB.locator('#online-room')).not.toBeVisible();
            await contextA2.close();
        } finally {
            await contextB.close();
        }
    });

    test('a dropped player is replaced by AI after the grace window', async ({browser}) => {
        const contextA = await browser.newContext();
        const contextB = await browser.newContext();
        const {pageA, pageB} = await hostAndJoin(contextA, contextB);

        try {
            await ensureTurn({pageA, pageB}, 0);
            await seed(pageA, {clear: [0, 1]});
            await send(pageA, 'e2e-stack-deck', {types: ['defuse']});
            await waitForHands(pageA, 0, 0);
            await pageA.waitForTimeout(1200);

            await contextA.close();

            await pageB.waitForFunction(
                () => window.GameState.getState().players[0].isAI === true,
                {timeout: RECONNECT_MS + 5000}
            );

            // Pause lifted with the takeover: the AI completes the turn.
            await pageB.waitForFunction(
                () => {
                    const s = window.GameState.getState();
                    return s.gamePhase === 'game-over' || s.currentPlayerIndex !== 0;
                },
                {timeout: 12000}
            );

            const after = await pageB.evaluate(() => {
                const s = window.GameState.getState();
                return {
                    isAI: s.players[0].isAI,
                    human: s.players[0].isHuman,
                    handLength: s.players[0].hand.length,
                    currentPlayerIndex: s.currentPlayerIndex,
                    gamePhase: s.gamePhase
                };
            });
            expect(after.isAI).toBe(true);
            expect(after.human).toBe(false);
            expect(after.handLength).toBe(1); // drew the stacked Defuse
        } finally {
            await contextB.close();
        }
    });

    test('intents are rejected while a human seat is disconnected', async ({browser}) => {
        const contextA = await browser.newContext();
        const contextB = await browser.newContext();
        const {pageA, pageB} = await hostAndJoin(contextA, contextB);

        try {
            await ensureTurn({pageA, pageB}, 0);
            await contextA.close();

            await pageB.waitForTimeout(200);
            await send(pageB, 'draw');

            await expect(pageB.locator('#online-status')).toContainText(
                'Waiting for a disconnected player to reconnect',
                {timeout: RECONNECT_MS - 500}
            );
        } finally {
            await contextB.close();
        }
    });

    test('a rejoin after takeover fails and clears the stored session', async ({browser}) => {
        const contextA = await browser.newContext();
        const contextB = await browser.newContext();
        const {pageA, pageB} = await hostAndJoin(contextA, contextB);

        try {
            await ensureTurn({pageA, pageB}, 0);
            expect(await storedSession(pageA)).toBeTruthy();

            const contextA2 = await contextWithStorage(browser, contextA);
            const pageA2 = await contextA2.newPage();

            await contextA.close();
            await pageB.waitForFunction(
                () => window.GameState.getState().players[0].isAI === true,
                {timeout: RECONNECT_MS + 5000}
            );

            await openOnline(pageA2);
            await pageA2.locator('#online-rejoin-btn').click();

            await expect(pageA2.locator('#online-status')).toHaveClass(/online-status--error/);
            await expect.poll(() => storedSession(pageA2), {timeout: 5000}).toBeNull();
            await expect(pageA2.locator('#online-rejoin-btn')).toBeHidden();

            await contextA2.close();
        } finally {
            await contextB.close();
        }
    });

    test('the host can fill a lobby seat with AI and the AI plays its turns', async ({browser}) => {
        const context = await browser.newContext();
        const page = await context.newPage();

        try {
            await openOnline(page);
            await page.locator('#online-name').fill('SoloHost');
            await page.locator('#online-host-btn').click();
            await page.waitForFunction(() =>
                /Room code: [A-Z2-9]{4}/.test(document.getElementById('online-room').textContent)
            );

            await page.locator('#online-add-ai-btn').click();
            await page.waitForFunction(
                () => document.querySelectorAll('#online-players .online-player').length === 2
            );
            await expect(page.locator('#online-players')).toContainText('AI 1');
            await expect(page.locator('#online-players')).toContainText('(AI)');

            await page.locator('#online-start-btn').click();
            await page.waitForSelector('#game-screen.screen--active');

            const aiSeat = await page.evaluate(() =>
                window.GameState.getState().players.map((p) => ({
                    name: p.name,
                    isAI: p.isAI,
                    isHuman: p.isHuman
                }))
            );
            expect(aiSeat).toHaveLength(2);
            expect(aiSeat[1].isAI).toBe(true);
            expect(aiSeat[1].isHuman).toBe(false);

            // Clear the board and put a harmless card on top so whichever seat
            // is first can hand the turn over; then wait for the human seat.
            await seed(page, {clear: [0, 1]});
            await send(page, 'e2e-stack-deck', {types: ['defuse', 'defuse']});
            await waitForHands(page, 0, 0);
            await page.waitForTimeout(1200);

            await page.waitForFunction(() => window.GameState.getState().currentPlayerIndex === 0, {
                timeout: 15000
            });

            // Drive the game to a decisive end: the human draws an Exploding
            // Kitten with an empty hand, so the AI wins and no turn stalls.
            await seed(page, {clear: [0, 1]});
            await send(page, 'e2e-stack-deck', {types: ['exploding_kitten']});
            await waitForHands(page, 0, 0);
            await page.waitForTimeout(1200);

            await page.locator('#draw-btn').click();
            await page.waitForFunction(
                () => window.GameState.getState().gamePhase === 'game-over',
                {timeout: 10000}
            );

            const final = await page.evaluate(() => {
                const s = window.GameState.getState();
                return {
                    alive: s.players.map((p) => p.isAlive),
                    winner: document.getElementById('winner-text').textContent
                };
            });
            expect(final.alive).toEqual([false, true]);
            expect(final.winner).toContain('AI 1');
        } finally {
            await context.close();
        }
    });
});
