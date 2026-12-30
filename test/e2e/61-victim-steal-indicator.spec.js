// Issue #303 — the victim of Favor or a cat steal sees the taken card fade
// out of their hand instead of it silently disappearing on the next render.

const {test, expect} = require('@playwright/test');
const {spawn} = require('child_process');
const path = require('path');
const {setupControlledGame} = require('./helpers');

const STOLEN_OUT = '.card--stolen-out';
const ONLINE_PORT = 8101;
const ONLINE_URL = `http://localhost:${ONLINE_PORT}`;

function cardBoxes(page) {
    return page.evaluate(() => {
        const boxes = {};
        document.querySelectorAll('#player-hand .card').forEach((el) => {
            const rect = el.getBoundingClientRect();
            boxes[el.dataset.instanceId] = {
                left: Math.round(rect.left),
                top: Math.round(rect.top),
                width: Math.round(rect.width),
                height: Math.round(rect.height)
            };
        });
        return boxes;
    });
}

async function stealFromHuman(page, {namedCard = null} = {}) {
    return page.evaluate((named) => {
        const state = window.GameState.getState();
        const human = state.players.find((p) => p.isHuman);
        const ai = state.players.find((p) => p.isAI);

        window.GameState.mutate((s) => {
            s.currentPlayerIndex = ai.id;
            s.turnPhase = 'action';
        });
        window.UIRenderer.forceRender();

        const cats = ai.hand.filter((c) => c.cornerIcon);
        const combo = window.Combo.detectCombo(cats);
        const result = window.Combo.resolveCombo(combo, ai.id, human.id, named);

        window.GameState.mutate((s) => {
            s.currentPlayerIndex = human.id;
            s.turnPhase = 'action';
        });
        window.UIRenderer.forceRender();

        const stolenId = result.stolenCard.instanceId;
        const stolenEl = document.querySelector(
            '#player-hand .card[data-instance-id="' + stolenId + '"]'
        );
        const during = {};
        document.querySelectorAll('#player-hand .card').forEach((el) => {
            const rect = el.getBoundingClientRect();
            during[el.dataset.instanceId] = {
                left: Math.round(rect.left),
                top: Math.round(rect.top),
                width: Math.round(rect.width),
                height: Math.round(rect.height)
            };
        });

        return {
            stolenId,
            humanId: human.id,
            stateHandIds: window.GameState.getState().players[human.id].hand.map(
                (c) => c.instanceId
            ),
            hasFadeClass: Boolean(stolenEl && stolenEl.classList.contains('card--stolen-out')),
            stolenInDom: Boolean(stolenEl),
            duringBoxes: during,
            handCountDuring: document.querySelectorAll('#player-hand .card').length
        };
    }, namedCard);
}

test.describe('Victim steal indicator (#303)', () => {
    test('AI Two of a Kind: the stolen card fades before the hand closes the gap', async ({
        page
    }) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'defuse', 'nope', 'skip', 'favor'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle'],
            aiHandCards: ['tacocat', 'tacocat', 'defuse']
        });

        const before = await cardBoxes(page);
        const result = await stealFromHuman(page);

        expect(result.hasFadeClass).toBe(true);
        expect(result.stolenInDom).toBe(true);
        expect(result.stateHandIds).not.toContain(result.stolenId);
        expect(result.handCountDuring).toBe(Object.keys(before).length);

        for (const [id, box] of Object.entries(result.duringBoxes)) {
            if (id === result.stolenId) continue;
            expect(box).toEqual(before[id]);
        }

        // The fade lasts 3 s (#308), so the card is still visible mid-fade.
        await page.waitForTimeout(1500);
        await expect(page.locator(STOLEN_OUT)).toHaveCount(1);
        await expect(
            page.locator(`#player-hand .card[data-instance-id="${result.stolenId}"]`)
        ).toHaveCount(1);

        await expect(page.locator(STOLEN_OUT)).toHaveCount(0, {timeout: 4000});
        await expect(
            page.locator(`#player-hand .card[data-instance-id="${result.stolenId}"]`)
        ).toHaveCount(0);
        await expect(page.locator('#player-hand .card')).toHaveCount(
            Object.keys(before).length - 1
        );
    });

    test('AI Three of a Kind: the named card fades out of the victim hand', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['tacocat', 'defuse', 'nope', 'skip', 'favor'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle'],
            aiHandCards: ['cattermelon', 'cattermelon', 'cattermelon']
        });

        const before = await cardBoxes(page);
        const result = await stealFromHuman(page, {namedCard: 'defuse'});
        const stolenId = await page.evaluate(() => window.GameState.getState().lastStolenCardId);

        expect(result.stolenId).toBe(stolenId);
        expect(result.hasFadeClass).toBe(true);
        expect(result.stolenInDom).toBe(true);
        expect(result.duringBoxes[stolenId]).toEqual(before[stolenId]);

        await expect(page.locator(STOLEN_OUT)).toHaveCount(0, {timeout: 4000});
        await expect(
            page.locator(`#player-hand .card[data-instance-id="${stolenId}"]`)
        ).toHaveCount(0);
    });

    test('multi-AI: a later AI-vs-AI steal does not drop the human victim fade', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 3,
            gameMode: 'ai',
            handCards: ['tacocat', 'defuse', 'nope', 'skip', 'favor'],
            deckCards: ['skip', 'attack', 'favor', 'shuffle'],
            aiHandCards: ['tacocat', 'tacocat', 'defuse']
        });

        const result = await page.evaluate(() => {
            function makeCard(type, id) {
                const def = window.CARD_TYPES[type];
                return {
                    instanceId: id,
                    type: type,
                    emoji: def.emoji,
                    name: def.name,
                    cornerIcon: def.cornerIcon || null
                };
            }

            let humanId;
            let ai1Id;
            let ai2Id;
            window.GameState.mutate((s) => {
                const human = s.players.find((p) => p.isHuman);
                const ais = s.players.filter((p) => p.isAI);
                humanId = human.id;
                ai1Id = ais[0].id;
                ai2Id = ais[1].id;
                ais[0].hand = [
                    makeCard('tacocat', 'multi-ai-taco-0'),
                    makeCard('tacocat', 'multi-ai-taco-1'),
                    makeCard('defuse', 'multi-ai-defuse')
                ];
                ais[1].hand = [
                    makeCard('cattermelon', 'multi-ai-melon-0'),
                    makeCard('cattermelon', 'multi-ai-melon-1'),
                    makeCard('cattermelon', 'multi-ai-melon-2')
                ];
                s.currentPlayerIndex = ais[0].id;
                s.turnPhase = 'action';
                s.activeModal = null;
            });
            window.UIRenderer.forceRender();

            const ai1 = window.GameState.getState().players[ai1Id];
            const combo1 = window.Combo.detectCombo(ai1.hand.filter((c) => c.cornerIcon));
            const steal1 = window.Combo.resolveCombo(combo1, ai1Id, humanId, null);
            const stolenHumanId = steal1.stolenCard.instanceId;

            window.GameState.mutate((s) => {
                s.currentPlayerIndex = ai2Id;
                s.turnPhase = 'action';
            });
            window.UIRenderer.forceRender();

            // A second, later steal overwrites the global steal markers before
            // the human's hand is rendered again.
            const ai2 = window.GameState.getState().players[ai2Id];
            const combo2 = window.Combo.detectCombo(ai2.hand.filter((c) => c.cornerIcon));
            const steal2 = window.Combo.resolveCombo(combo2, ai2Id, ai1Id, 'defuse');

            window.GameState.mutate((s) => {
                s.currentPlayerIndex = humanId;
                s.turnPhase = 'action';
            });
            window.UIRenderer.forceRender();

            const el = document.querySelector(
                '#player-hand .card[data-instance-id="' + stolenHumanId + '"]'
            );
            return {
                stolenHumanId: stolenHumanId,
                secondStolenId: steal2.stolenCard.instanceId,
                marker: window.GameState.getState().lastStolenCardId,
                hasFadeClass: Boolean(el && el.classList.contains('card--stolen-out')),
                inDom: Boolean(el)
            };
        });

        // The second steal came from AI1, not the human, so the marker no longer
        // points at the human's card when the hand returns.
        expect(result.secondStolenId).not.toBe(result.stolenHumanId);
        expect(result.marker).not.toBe(result.stolenHumanId);
        expect(result.hasFadeClass).toBe(true);
        expect(result.inDom).toBe(true);

        await expect(page.locator(STOLEN_OUT)).toHaveCount(0, {timeout: 4000});
        await expect(
            page.locator(`#player-hand .card[data-instance-id="${result.stolenHumanId}"]`)
        ).toHaveCount(0);
    });

    test('Favor: the card picked in the give modal fades when the hand returns', async ({page}) => {
        await setupControlledGame(page, {
            playerCount: 2,
            gameMode: 'ai',
            handCards: ['skip', 'defuse', 'nope'],
            deckCards: ['attack', 'favor', 'shuffle'],
            aiHandCards: ['favor', 'skip']
        });

        const humanCardId = await page.evaluate(() => {
            const state = window.GameState.getState();
            const human = state.players.find((p) => p.isHuman);
            const ai = state.players.find((p) => p.isAI);
            window.GameState.setState({
                currentPlayerIndex: ai.id,
                activeModal: 'favor-give-modal',
                modalData: {targetPlayerId: human.id, requesterId: ai.id}
            });
            window.UIRenderer.forceRender();
            return human.hand[0].instanceId;
        });

        await page.locator(`#favor-give-cards .card[data-instance-id="${humanCardId}"]`).click();

        const result = await page.evaluate((cardId) => {
            const state = window.GameState.getState();
            const human = state.players.find((p) => p.isHuman);
            window.GameState.mutate((s) => {
                s.currentPlayerIndex = human.id;
                s.turnPhase = 'action';
            });
            window.UIRenderer.forceRender();
            const el = document.querySelector(
                '#player-hand .card[data-instance-id="' + cardId + '"]'
            );
            return {
                hasFadeClass: Boolean(el && el.classList.contains('card--stolen-out')),
                inDom: Boolean(el)
            };
        }, humanCardId);

        expect(result.hasFadeClass).toBe(true);
        expect(result.inDom).toBe(true);
        await expect(page.locator(STOLEN_OUT)).toHaveCount(0, {timeout: 4000});
        await expect(
            page.locator(`#player-hand .card[data-instance-id="${humanCardId}"]`)
        ).toHaveCount(0);
    });

    test('prefers-reduced-motion skips the fade and updates the hand instantly', async ({
        browser
    }) => {
        const context = await browser.newContext({reducedMotion: 'reduce'});
        const page = await context.newPage();
        try {
            await setupControlledGame(page, {
                playerCount: 2,
                gameMode: 'ai',
                handCards: ['tacocat', 'defuse', 'nope', 'skip', 'favor'],
                deckCards: ['skip', 'attack', 'favor', 'shuffle'],
                aiHandCards: ['tacocat', 'tacocat', 'defuse']
            });

            const result = await stealFromHuman(page);
            expect(result.hasFadeClass).toBe(false);
            expect(result.stolenInDom).toBe(false);
            await expect(page.locator('#player-hand .card')).toHaveCount(4);
        } finally {
            await context.close();
        }
    });
});

test.describe('Victim steal indicator online (#303)', () => {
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

    async function send(page, type, payload = {}) {
        await page.evaluate(({intent, data}) => window.OnlineClient.sendIntent(intent, data), {
            intent: type,
            data: payload
        });
    }

    async function ensureTurn(pageA, pageB, wanted) {
        const current = await pageA.evaluate(() => window.GameState.getState().currentPlayerIndex);
        if (current === wanted) return;

        await send(pageA, 'e2e-stack-deck', {types: ['skip', 'skip', 'skip', 'defuse']});
        await pageB.locator('#draw-btn').click();
        await pageA.waitForFunction(
            (id) => window.GameState.getState().currentPlayerIndex === id,
            wanted
        );
    }

    async function hostAndJoin(contextA, contextB) {
        const pageA = await contextA.newPage();
        const pageB = await contextB.newPage();

        for (const page of [pageA, pageB]) {
            await page.goto(ONLINE_URL);
            await page.waitForSelector('#setup-screen.screen--active');
            await page.locator('[data-mode="online"]').click();
            await page.waitForSelector('#online-panel:not(.hidden)');
        }

        await pageA.locator('#online-name').fill('Alice');
        await pageA.locator('#online-host-btn').click();
        await pageA.waitForFunction(() =>
            /Room code: [A-Z2-9]{4}/.test(document.getElementById('online-room').textContent)
        );
        const code = (await pageA.locator('#online-room').textContent()).match(/([A-Z2-9]{4})/)[1];

        await pageB.locator('#online-name').fill('Bob');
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
        return {pageA, pageB};
    }

    test('online Favor: the giver sees their chosen card fade out', async ({browser}) => {
        const contextA = await browser.newContext();
        const contextB = await browser.newContext();
        const {pageA, pageB} = await hostAndJoin(contextA, contextB);

        try {
            await ensureTurn(pageA, pageB, 0);
            await pageA.waitForTimeout(500);
            await send(pageA, 'e2e-clear-hand', {playerId: 0});
            await send(pageA, 'e2e-clear-hand', {playerId: 1});
            await send(pageA, 'e2e-give', {playerId: 0, cardType: 'favor'});
            await send(pageA, 'e2e-give', {playerId: 1, cardType: 'skip'});
            await send(pageA, 'e2e-give', {playerId: 1, cardType: 'defuse'});

            for (const page of [pageA, pageB]) {
                await page.waitForFunction(() => {
                    const s = window.GameState.getState();
                    return s.players[0].hand.length === 1 && s.players[1].hand.length === 2;
                });
            }
            await pageA.waitForTimeout(1200);

            const bCardId = await pageB.evaluate(() => {
                const id = window.GameState.getState().players[1].hand[0].instanceId;
                window.__victimFade = null;
                const hand = document.getElementById('player-hand');
                new MutationObserver(() => {
                    const el = hand.querySelector('.card--stolen-out');
                    if (el && !window.__victimFade) {
                        window.__victimFade = {
                            id: el.dataset.instanceId,
                            handCount: hand.querySelectorAll('.card').length
                        };
                    }
                }).observe(hand, {
                    subtree: true,
                    childList: true,
                    attributes: true,
                    attributeFilter: ['class']
                });
                return id;
            });

            await pageA.locator('#player-hand .card[data-card-type="favor"]').click();
            await expect(pageB.locator('#favor-give-modal')).toHaveClass(/modal--active/);
            await pageB.locator(`#favor-give-cards .card[data-instance-id="${bCardId}"]`).click();

            await pageB.waitForFunction(() => window.__victimFade !== null);
            const fade = await pageB.evaluate(() => window.__victimFade);
            expect(fade.id).toBe(bCardId);
            expect(fade.handCount).toBe(2);

            await expect(
                pageB.locator(`#player-hand .card[data-instance-id="${bCardId}"]`)
            ).toHaveCount(0, {timeout: 4000});
            await expect(pageB.locator('#player-hand .card')).toHaveCount(1);
        } finally {
            await contextA.close();
            await contextB.close();
        }
    });
});
