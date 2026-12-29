// M3-B: Favor + cat combos online.
//
// Boots the real game server with E2E deal-control intents enabled and
// drives two independent browser contexts through the M3-B flows: Favor
// (auto-target + nopeable), Two/Three of a Kind, Five Different, and the
// anti-cheat rejects for modal-bound intents.

const {test, expect} = require('@playwright/test');
const {spawn} = require('child_process');
const path = require('path');

const ONLINE_PORT = 8100;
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

async function setupScenario(browser, {aCards, bCards}) {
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
    // (Also lets freshly dealt cards finish their slide-in animation.)
    await pageA.waitForTimeout(1200);

    return {contextA, contextB, pageA, pageB};
}

async function playHandCard(page, type) {
    await page.locator(`#player-hand .card[data-card-type="${type}"]`).first().click();
}

async function selectComboAndConfirm(page, count) {
    await expect(page.locator('#combo-modal')).toHaveClass(/modal--active/);
    const cards = page.locator('#combo-card-selector .card');
    await expect(cards).toHaveCount(count);
    for (let i = 0; i < count; i++) {
        await cards.nth(i).click();
    }
    await page.locator('#combo-confirm-btn').click();
}

async function waitForState(page, fn, arg) {
    await expect.poll(() => page.evaluate(fn, arg), {timeout: 15000}).toBe(true);
}

test.describe('Online favor + combos (M3-B)', () => {
    test('favor auto-targets the only opponent and the giver chooses the card', async ({
        browser
    }) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCards: ['favor'],
            bCards: ['skip']
        });

        try {
            await playHandCard(pageA, 'favor');

            // The give modal is addressed to B only.
            await expect(pageB.locator('#favor-give-modal')).toHaveClass(/modal--active/);
            await expect(pageA.locator('#favor-give-modal')).not.toHaveClass(/modal--active/);

            const bCardId = await pageB.evaluate(
                () => window.GameState.getState().players[1].hand[0].instanceId
            );
            await pageB.locator(`#favor-give-cards .card[data-instance-id="${bCardId}"]`).click();

            await waitForState(pageA, () => {
                const s = window.GameState.getState();
                return (
                    s.activeModal === null &&
                    s.players[0].hand.some((c) => c.type === 'skip') &&
                    s.players[1].hand.length === 0
                );
            });
            await waitForState(pageB, () => {
                const s = window.GameState.getState();
                return s.activeModal === null && s.players[1].hand.length === 0;
            });

            for (const page of [pageA, pageB]) {
                const state = await page.evaluate(() => window.GameState.getState());
                expect(state.currentPlayerIndex).toBe(0);
                expect(state.actionLog.some((e) => e.type === 'FAVER_GIVEN')).toBe(true);
                expect(state.discardPile.some((c) => c.type === 'favor')).toBe(true);
            }
            const handA = await pageA.evaluate(() => window.GameState.getState().players[0].hand);
            expect(handA.map((c) => c.type)).toEqual(['skip']);
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('favor is nopeable and a cancelled favor never opens the give modal', async ({
        browser
    }) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCards: ['favor'],
            bCards: ['nope']
        });

        try {
            await playHandCard(pageA, 'favor');

            for (const page of [pageA, pageB]) {
                await expect(page.locator('#nope-modal')).toHaveClass(/modal--active/);
            }
            await expect(pageB.locator('#nope-yes-btn')).toBeEnabled();
            await pageB.locator('#nope-yes-btn').click();

            for (const page of [pageA, pageB]) {
                await waitForState(page, () => {
                    const s = window.GameState.getState();
                    return (
                        s.activeModal === null &&
                        s.actionLog.some((e) => /Action cancelled/.test(e.description || ''))
                    );
                });
                await expect(page.locator('#favor-give-modal')).not.toHaveClass(/modal--active/);
            }

            for (const page of [pageA, pageB]) {
                const state = await page.evaluate(() => window.GameState.getState());
                expect(state.currentPlayerIndex).toBe(0);
                expect(state.players[0].hand.length).toBe(0);
                expect(state.players[1].hand.some((c) => c.type === 'nope')).toBe(false);
                expect(state.actionLog.some((e) => e.type === 'FAVER_GIVEN')).toBe(false);
            }
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('Two of a Kind steals a card from the only opponent', async ({browser}) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCards: ['tacocat', 'tacocat'],
            bCards: ['attack']
        });

        try {
            await playHandCard(pageA, 'tacocat');
            await selectComboAndConfirm(pageA, 2);

            await waitForState(pageA, () => {
                const s = window.GameState.getState();
                return (
                    s.players[0].hand.some((c) => c.type === 'attack') &&
                    s.players[1].hand.length === 0
                );
            });
            await waitForState(pageB, () => {
                const s = window.GameState.getState();
                return s.activeModal === null && s.players[1].hand.length === 0;
            });

            for (const page of [pageA, pageB]) {
                const state = await page.evaluate(() => window.GameState.getState());
                expect(state.currentPlayerIndex).toBe(0);
                expect(state.discardPile.filter((c) => c.type === 'tacocat')).toHaveLength(2);
                expect(state.actionLog.some((e) => e.type === 'COMBO_RESOLVED')).toBe(true);
            }
            const handA = await pageA.evaluate(() => window.GameState.getState().players[0].hand);
            expect(handA.map((c) => c.type)).toEqual(['attack']);
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('Three of a Kind names a card and only the actor sees the naming modal', async ({
        browser
    }) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCards: ['cattermelon', 'cattermelon', 'cattermelon'],
            bCards: ['shuffle']
        });

        try {
            await playHandCard(pageA, 'cattermelon');
            await selectComboAndConfirm(pageA, 3);

            await expect(pageA.locator('#three-kind-modal')).toHaveClass(/modal--active/);
            await expect(pageB.locator('#three-kind-modal')).not.toHaveClass(/modal--active/);

            await pageA.locator('#card-name-select').selectOption('shuffle');
            await pageA.locator('#three-kind-confirm-btn').click();

            await waitForState(pageA, () => {
                const s = window.GameState.getState();
                return (
                    s.activeModal === null &&
                    s.players[0].hand.some((c) => c.type === 'shuffle') &&
                    s.players[1].hand.length === 0
                );
            });
            await waitForState(pageB, () => {
                const s = window.GameState.getState();
                return s.activeModal === null && s.players[1].hand.length === 0;
            });

            for (const page of [pageA, pageB]) {
                const state = await page.evaluate(() => window.GameState.getState());
                expect(state.currentPlayerIndex).toBe(0);
                expect(state.discardPile.filter((c) => c.type === 'cattermelon')).toHaveLength(3);
                expect(state.actionLog.some((e) => e.type === 'COMBO_RESOLVED')).toBe(true);
            }
            const handA = await pageA.evaluate(() => window.GameState.getState().players[0].hand);
            expect(handA.map((c) => c.type)).toEqual(['shuffle']);
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('Five Different opens the discard browser for the actor and picks a known card', async ({
        browser
    }) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCards: [
                'tacocat',
                'cattermelon',
                'hairy_potato_cat',
                'beard_cat',
                'rainbow_cat',
                'skip'
            ],
            bCards: ['defuse']
        });

        try {
            // Put a known card in the discard pile: play Skip, then come back
            // to A (B draws a stacked Skip and passes the turn).
            await playHandCard(pageA, 'skip');
            await waitForState(pageA, () => window.GameState.getState().currentPlayerIndex === 1);
            await ensureTurn({pageA, pageB}, 0);

            await playHandCard(pageA, 'tacocat');
            await selectComboAndConfirm(pageA, 5);

            await expect(pageA.locator('#discard-browser-modal')).toHaveClass(/modal--active/);
            await expect(pageB.locator('#discard-browser-modal')).not.toHaveClass(/modal--active/);

            await pageA
                .locator('#discard-browser-modal .card[data-card-type="skip"]')
                .first()
                .click();

            await waitForState(pageA, () => {
                const s = window.GameState.getState();
                return s.activeModal === null && s.players[0].hand.some((c) => c.type === 'skip');
            });
            await waitForState(pageB, () => {
                const s = window.GameState.getState();
                return s.activeModal === null && s.players[0].hand.length === 1;
            });

            for (const page of [pageA, pageB]) {
                const state = await page.evaluate(() => window.GameState.getState());
                expect(state.currentPlayerIndex).toBe(0);
                expect(state.actionLog.some((e) => e.type === 'CARD_PICKED_FROM_DISCARD')).toBe(
                    true
                );
            }
            const handA = await pageA.evaluate(() => window.GameState.getState().players[0].hand);
            expect(handA.map((c) => c.type)).toEqual(['skip']);
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });

    test('modal-bound intents from the wrong player are rejected without state changes', async ({
        browser
    }) => {
        const {contextA, contextB, pageA, pageB} = await setupScenario(browser, {
            aCards: ['tacocat', 'tacocat'],
            bCards: ['skip']
        });

        try {
            const before = await pageB.evaluate(() => JSON.stringify(window.GameState.getState()));
            const bCardId = await pageB.evaluate(
                () => window.GameState.getState().players[1].hand[0].instanceId
            );
            const aCardIds = await pageA.evaluate(() =>
                window.GameState.getState().players[0].hand.map((c) => c.instanceId)
            );

            // No favor-give modal is open for B.
            await send(pageB, 'favor-give', {cardInstanceId: bCardId});
            await expect(pageB.locator('#online-status')).toContainText('No favor give is open.');
            const afterFavor = await pageB.evaluate(() =>
                JSON.stringify(window.GameState.getState())
            );
            expect(afterFavor).toBe(before);

            // B is not the active player, so A's card ids cannot form a combo.
            await send(pageB, 'combo-submit', {cardInstanceIds: aCardIds});
            await expect(pageB.locator('#online-status')).toContainText('Not your turn.');
            const afterCombo = await pageB.evaluate(() =>
                JSON.stringify(window.GameState.getState())
            );
            expect(afterCombo).toBe(before);
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });
});
