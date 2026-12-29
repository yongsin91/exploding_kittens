// M4-B: server robustness — intent flood drop and idle room expiry.
//
// Rate limiting is exercised against the real server on a short-lived
// two-player game; idle expiry spawns a second server with a 1.5s idle window
// and a fast sweep so the test does not wait two hours.

const {test, expect} = require('@playwright/test');
const {spawn} = require('child_process');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '../..');

async function startServer(port, extraEnv = {}) {
    const serverProcess = spawn('node', ['packages/server/src/index.js'], {
        cwd: REPO_ROOT,
        env: {...process.env, PORT: String(port), EK_E2E: '1', ...extraEnv},
        stdio: 'pipe'
    });

    for (let attempt = 0; attempt < 50; attempt++) {
        try {
            const res = await fetch(`http://localhost:${port}/`);
            if (res.ok) return serverProcess;
        } catch {
            // not up yet
        }
        await new Promise((r) => setTimeout(r, 200));
    }
    serverProcess.kill();
    throw new Error('game server did not start on port ' + port);
}

async function openOnline(page, url) {
    await page.goto(url);
    await page.waitForSelector('#setup-screen.screen--active');
    await page.locator('[data-mode="online"]').click();
    await page.waitForSelector('#online-panel:not(.hidden)');
}

async function hostAndJoin(contextA, contextB, url, nameA = 'Alice', nameB = 'Bob') {
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    await openOnline(pageA, url);
    await openOnline(pageB, url);

    await pageA.locator('#online-name').fill(nameA);
    await pageA.locator('#online-host-btn').click();
    await pageA.waitForFunction(() =>
        /Room code: [A-Z2-9]{4}/.test(document.getElementById('online-room').textContent)
    );
    const code = (await pageA.locator('#online-room').textContent()).match(/[A-Z2-9]{4}/)[0];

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

test.describe('Online intent rate limiting (M4-B)', () => {
    const PORT = 8103;
    const URL = `http://localhost:${PORT}`;
    let serverProcess = null;

    test.beforeAll(async () => {
        serverProcess = await startServer(PORT);
    });

    test.afterAll(() => {
        if (serverProcess) {
            serverProcess.kill();
            serverProcess = null;
        }
    });

    test('an intent flood is dropped and a later intent still processes', async ({browser}) => {
        const contextA = await browser.newContext();
        const contextB = await browser.newContext();
        const {pageA} = await hostAndJoin(contextA, contextB, URL);

        try {
            await send(pageA, 'e2e-clear-hand', {playerId: 0});
            await pageA.waitForFunction(
                () => window.GameState.getState().players[0].hand.length === 0
            );

            // Let earlier seeding intents fall out of the 1s sliding window.
            await pageA.waitForTimeout(1100);

            // First 10 of a 15-intent burst fit under MAX_INTENTS_PER_SECOND;
            // the remaining 5 are silently dropped.
            await pageA.evaluate(() => {
                for (let i = 0; i < 15; i++) {
                    window.OnlineClient.sendIntent('e2e-give', {
                        playerId: 0,
                        cardType: 'skip'
                    });
                }
            });
            await pageA.waitForTimeout(400);

            expect(
                await pageA.evaluate(() => window.GameState.getState().players[0].hand.length)
            ).toBe(10);

            // Once the window has slid past the flood, a fresh intent works.
            await pageA.waitForTimeout(1100);
            await send(pageA, 'e2e-give', {playerId: 0, cardType: 'skip'});
            await pageA.waitForFunction(
                () => window.GameState.getState().players[0].hand.length === 11
            );
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });
});

test.describe('Online idle room expiry (M4-B)', () => {
    const PORT = 8104;
    const URL = `http://localhost:${PORT}`;
    const IDLE_MS = 1500;
    const SWEEP_MS = 200;
    let serverProcess = null;

    test.beforeAll(async () => {
        serverProcess = await startServer(PORT, {
            EK_ROOM_IDLE_MS: String(IDLE_MS),
            EK_ROOM_SWEEP_MS: String(SWEEP_MS)
        });
    });

    test.afterAll(() => {
        if (serverProcess) {
            serverProcess.kill();
            serverProcess = null;
        }
    });

    test('an idle room closes and the same server hosts a new one', async ({browser}) => {
        const context = await browser.newContext();
        const page = await context.newPage();

        try {
            await openOnline(page, URL);
            await page.locator('#online-name').fill('IdleHost');
            await page.locator('#online-host-btn').click();
            await page.waitForFunction(() =>
                /Room code: [A-Z2-9]{4}/.test(document.getElementById('online-room').textContent)
            );
            const firstCode = (await page.locator('#online-room').textContent()).match(
                /[A-Z2-9]{4}/
            )[0];

            // Nobody touches the room; the sweep should evict it.
            await page.waitForTimeout(IDLE_MS + SWEEP_MS + 500);

            await page.locator('#online-host-btn').click();
            await page.waitForFunction(
                (oldCode) => {
                    const match = document
                        .getElementById('online-room')
                        .textContent.match(/[A-Z2-9]{4}/);
                    return match !== null && match[0] !== oldCode;
                },
                firstCode,
                {timeout: 5000}
            );
        } finally {
            await context.close();
        }
    });
});
