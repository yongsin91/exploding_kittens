// Re-render preservation in the UI renderer: unchanged discard tops, hands and
// opponent panels keep their DOM elements so running CSS animations survive.

const {test, expect} = require('@playwright/test');
const {setupControlledGame} = require('./helpers');

test.describe('Re-render preservation (10-ui-renderer)', () => {
    test('the discard top card keeps its element when it is unchanged', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'attack', 'favor']});

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const def = window.CARD_TYPES.shuffle;
                state.discardPile.push({
                    instanceId: 'kept-discard-card',
                    type: 'shuffle',
                    emoji: def.emoji,
                    name: def.name,
                    cornerIcon: def.cornerIcon || null
                });
            });
            window.UIRenderer.forceRender();
            window.__discardTop = document.querySelector('#discard-pile .card');
        });

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.attackTurnsRemaining = 2;
            });
            window.UIRenderer.forceRender();
        });

        const result = await page.evaluate(() => {
            const card = document.querySelector('#discard-pile .card');
            return {
                sameElement: card === window.__discardTop,
                instanceId: card && card.dataset.instanceId
            };
        });

        expect(result.instanceId).toBe('kept-discard-card');
        expect(result.sameElement).toBe(true);
    });

    test('hand cards keep their elements when the hand is unchanged', async ({page}) => {
        await setupControlledGame(page, {handCards: ['skip', 'attack', 'favor']});

        await page.evaluate(() => {
            window.__handCards = Array.from(document.querySelectorAll('#player-hand .card'));
        });

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                state.attackTurnsRemaining = 1;
            });
            window.UIRenderer.forceRender();
        });

        const result = await page.evaluate(() => {
            const cards = Array.from(document.querySelectorAll('#player-hand .card'));
            return {
                count: cards.length,
                sameElements:
                    cards.length === window.__handCards.length &&
                    cards.every(function (card, index) {
                        return card === window.__handCards[index];
                    })
            };
        });

        expect(result.count).toBe(3);
        expect(result.sameElements).toBe(true);
    });

    test('opponent panels are updated in place when the opponent set is unchanged', async ({
        page
    }) => {
        await setupControlledGame(page, {playerCount: 3});

        await page.evaluate(() => {
            window.__panel = document.querySelector('.opponent-panel');
        });

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const ai = state.players.find(function (p) {
                    return p.isAI;
                });
                ai.isAlive = false;
            });
            window.UIRenderer.forceRender();
        });

        const result = await page.evaluate(() => {
            const panel = document.querySelector('.opponent-panel');
            return {
                sameElement: panel === window.__panel,
                eliminated: panel.classList.contains('opponent-panel--eliminated')
            };
        });

        expect(result.sameElement).toBe(true);
        expect(result.eliminated).toBe(true);
    });

    test('opponent panels are re-appended in player order', async ({page}) => {
        await setupControlledGame(page, {playerCount: 3});

        await page.evaluate(() => {
            const area = document.querySelector('#opponents-area');
            const panels = Array.from(area.querySelectorAll('.opponent-panel'));
            area.insertBefore(panels[1], panels[0]);
        });

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const ai = state.players.find(function (p) {
                    return p.isAI;
                });
                ai.hand.push({instanceId: 'extra-card', type: 'skip'});
            });
            window.UIRenderer.forceRender();
        });

        const result = await page.evaluate(() => {
            const state = window.GameState.getState();
            return {
                rendered: Array.from(
                    document.querySelectorAll('#opponents-area .opponent-panel')
                ).map(function (panel) {
                    return panel.dataset.playerId;
                }),
                expected: state.players
                    .filter(function (player, index) {
                        return index !== state.currentPlayerIndex;
                    })
                    .map(function (player) {
                        return String(player.id);
                    })
            };
        });

        expect(result.rendered).toEqual(result.expected);
    });

    test('an opponent hand shows a single manifest card back whatever its size', async ({page}) => {
        await setupControlledGame(page, {playerCount: 2});

        const result = await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const ai = state.players.find(function (p) {
                    return p.isAI;
                });
                for (let i = 0; i < 7; i++) {
                    ai.hand.push({instanceId: 'back-test-' + i, type: 'skip'});
                }
            });
            window.UIRenderer.forceRender();

            const visual = document.querySelector('.opponent-cards-visual');
            const images = Array.from(visual.querySelectorAll('img'));
            return {
                count: images.length,
                src: images[0] && images[0].getAttribute('src'),
                width: images[0] && images[0].getAttribute('width'),
                height: images[0] && images[0].getAttribute('height')
            };
        });

        expect(result.count).toBe(1);
        expect(result.src).toBe('assets/cards/back.png');
        expect(result.width).toBe('80');
        expect(result.height).toBe('112');
    });
});
