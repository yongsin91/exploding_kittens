// M3-C: M3 exit-gate coverage — StF privacy, a complete online game, Play
// Again over the wire, and draw-pile/hand redaction after several plays.
//
// Same harness as the M3-A/M3-B specs: the real game server is spawned with
// EK_E2E=1 so deterministic deal-control intents are registered, then two
// independent browser contexts drive the flows as two real clients.

const {test, expect} = require('@playwright/test');
const {spawn} = require('child_process');
const path = require('path');

const ONLINE_PORT = 8101;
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

async function setupScenario(browser, {aCards = [], bCards = []}) {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const {pageA, pageB} = await hostAndJoin(contextA, contextB);

    await ensureTurn({pageA, pageB}, 0);
    await seed(pageA, {
        clear: [0, 1],
        give: [
            ...aCards.map((type) => ({playerId: 0, type})),
            ...bCards.map((type) => ({playerId: 1, type}))
        ]
    });

    for (const page of [pageA, pageB]) {
        await page.waitForFunction(
            ({aCount, bCount}) => {
                const s = window.GameState.getState();
                return s.players[0].hand.length === aCount && s.players[1].hand.length === bCount;
            },
            {aCount: aCards.length, bCount: bCards.length}
        );
    }

    // Seed uses several intents in a burst. The server silently drops more
    // than 10 intents/second, so let that window clear before the test acts.
    await pageA.waitForTimeout(1200);

    return {contextA, contextB, pageA, pageB};
}

async function playHandCard(page, type) {
    await page.locator(`#player-hand .card[data-card-type="${type}"]`).first().click();
}

async function waitForState(page, fn, arg) {
    await expect.poll(() => page.evaluate(fn, arg), {timeout: 15000}).toBe(true);
}

// Clear both hands, put an Exploding Kitten on top, and have seat 0 draw it
// with no Defuse in hand. Seat 1 is the only survivor.
async function driveToGameOver({pageA, pageB}) {
    await seed(pageA, {clear: [0, 1]});
    await send(pageA, 'e2e-stack-deck', {types: ['exploding_kitten']});
    for (const page of [pageA, pageB]) {
        await page.waitForFunction(() => {
            const s = window.GameState.getState();
            return s.players[0].hand.length === 0 && s.players[1].hand.length === 0;
        });
    }
    await pageA.waitForTimeout(1200);

    await pageA.locator('#draw-btn').click();

    for (const page of [pageA, pageB]) {
        await waitForState(page, () => window.GameState.getState().gamePhase === 'game-over');
        await expect(page.locator('#game-over-screen')).toHaveClass(/screen--active/);
    }
}

test.describe('Online M3 exit gate (M3-C)', () => {
    test('See the Future is private: only the actor sees the peeked cards', async ({browser}) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCards: ['see_the_future'],
            bCards: []
        });

        try {
            const peekedTypes = ['attack', 'skip', 'shuffle'];
            await send(pageA, 'e2e-stack-deck', {types: peekedTypes});
            await pageA.waitForTimeout(1200);

            await playHandCard(pageA, 'see_the_future');

            // The actor's mirror carries the real peek and the modal renders it.
            await waitForState(pageA, () => {
                const s = window.GameState.getState();
                return (
                    s.activeModal === 'peek-modal' &&
                    s.modalData.peekedCards &&
                    s.modalData.peekedCards.length === 3
                );
            });
            const seen = await pageA.evaluate(() =>
                window.GameState.getState().modalData.peekedCards.map((c) => c.type)
            );
            expect(seen).toEqual(peekedTypes);
            await expect(pageA.locator('#peek-modal')).toHaveClass(/modal--active/);
            for (const type of peekedTypes) {
                await expect(
                    pageA.locator(`#peek-cards .card[data-card-type="${type}"]`)
                ).toHaveCount(1);
            }

            // The opponent receives no modal, no modal data, and no card type.
            await expect(pageB.locator('#peek-modal')).not.toHaveClass(/modal--active/);
            const bView = await pageB.evaluate(() => {
                const s = window.GameState.getState();
                const cards = [
                    ...s.drawPile,
                    ...s.discardPile,
                    ...s.players.flatMap((p) => p.hand)
                ];
                const leakedDom = document.querySelectorAll(
                    '[data-card-type="attack"], [data-card-type="skip"], [data-card-type="shuffle"]'
                ).length;
                return {
                    activeModal: s.activeModal,
                    modalData: s.modalData,
                    cardTypes: cards.map((c) => c.type),
                    leakedDom,
                    peekText: (document.getElementById('peek-cards').textContent || '').trim()
                };
            });
            expect(bView.activeModal).toBe(null);
            expect(bView.modalData).toEqual({});
            expect(bView.peekText).toBe('');
            expect(bView.leakedDom).toBe(0);
            for (const type of peekedTypes) {
                expect(bView.cardTypes).not.toContain(type);
            }

            // Dismissing the peek routes to the dismiss-peek intent and closes
            // it on both mirrors.
            await pageA.locator('#peek-modal .modal-close').click();
            for (const page of [pageA, pageB]) {
                await waitForState(page, () => window.GameState.getState().activeModal === null);
                await expect(page.locator('#peek-modal')).not.toHaveClass(/modal--active/);
            }
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('a full game completes over the wire and both clients show the win screen', async ({
        browser
    }) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCards: [],
            bCards: []
        });

        try {
            await driveToGameOver({pageA, pageB});

            for (const page of [pageA, pageB]) {
                const state = await page.evaluate(() => window.GameState.getState());
                expect(state.gamePhase).toBe('game-over');
                expect(state.players[0].isAlive).toBe(false);
                expect(state.players[1].isAlive).toBe(true);
                await expect(page.locator('#winner-text')).toContainText('Bob');
                await expect(page.locator('#winner-text')).toContainText('wins');
                await expect(page.locator('#game-screen')).not.toHaveClass(/screen--active/);
            }
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('Play Again returns both clients to setup and closes their sockets', async ({browser}) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCards: [],
            bCards: []
        });

        try {
            await driveToGameOver({pageA, pageB});

            await pageA.locator('#play-again-btn').click();

            for (const page of [pageA, pageB]) {
                await page.waitForSelector('#setup-screen.screen--active');
                await expect(page.locator('#game-over-screen')).not.toHaveClass(/screen--active/);
                const online = await page.evaluate(() => ({
                    active: window.OnlineClient.isActive(),
                    playerId: window.OnlineClient.myPlayerId()
                }));
                expect(online.active).toBe(false);
                expect(online.playerId).toBe(null);
            }
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('draw pile and opponent hands stay redacted after several plays', async ({browser}) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCards: ['skip', 'skip'],
            bCards: ['skip', 'skip']
        });

        try {
            // A plays Skip, then B plays Skip — a couple of real actions over
            // the wire through the new intent paths.
            await playHandCard(pageA, 'skip');
            await waitForState(pageA, () => window.GameState.getState().currentPlayerIndex === 1);
            await playHandCard(pageB, 'skip');
            await waitForState(pageA, () => window.GameState.getState().currentPlayerIndex === 0);

            for (const page of [pageA, pageB]) {
                const check = await page.evaluate(() => {
                    const s = window.GameState.getState();
                    const me = window.OnlineClient.myPlayerId();
                    const opponent = s.players.find((p) => p.id !== me);
                    return {
                        drawPileRedacted: s.drawPile.every(
                            (c) => c.type === 'hidden' && c.instanceId.startsWith('hidden-')
                        ),
                        drawPileSize: s.drawPile.length,
                        opponentHandRedacted: opponent.hand.every(
                            (c) => c.type === 'hidden' && c.instanceId.startsWith('hidden-')
                        ),
                        opponentHandSize: opponent.hand.length
                    };
                });
                expect(check.drawPileSize).toBeGreaterThan(0);
                expect(check.drawPileRedacted).toBe(true);
                expect(check.opponentHandSize).toBeGreaterThan(0);
                expect(check.opponentHandRedacted).toBe(true);
            }
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });
});
