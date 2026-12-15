// Nope button disabled when human player has no Nope card
// Tests that the Nope modal disables the Nope button when the human
// player cannot nope, and skips the modal entirely when nobody can nope.

const {test, expect} = require('@playwright/test');
const {gotoGame, startGame, waitForHumanTurn} = require('./helpers');

test.describe('Nope Button Disabled (no Nope card)', () => {
    test('Nope button is disabled when human has no Nope card', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 3, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const human = state.players.find((p) => p.isHuman);
                if (human) {
                    human.hand = [
                        {
                            instanceId: 'h-skip-1',
                            type: 'skip',
                            emoji: '⏭️',
                            name: 'Skip',
                            cornerIcon: null
                        }
                    ];
                }
                const ai2 = state.players.find((p) => p.isAI && p.id !== 1);
                if (ai2) {
                    ai2.hand = [
                        {
                            instanceId: 'ai2-nope-1',
                            type: 'nope',
                            emoji: '🚫',
                            name: 'Nope',
                            cornerIcon: null
                        }
                    ];
                }
            });
            window.UIRenderer.forceRender();
        });
        await page.waitForTimeout(200);

        await page.evaluate(() => {
            window.Nope.openNopeWindow({
                type: 'card',
                playerId: 1,
                cards: [
                    {
                        type: 'attack',
                        instanceId: 'ai1-attack-1',
                        emoji: '⚡',
                        name: 'Attack',
                        cornerIcon: null
                    }
                ],
                description: 'AI plays Attack',
                resolver: () => {}
            });
        });

        const nopeModal = page.locator('#nope-modal');
        await expect(nopeModal).toHaveClass(/modal--active/, {timeout: 2000});

        const nopeYesBtn = page.locator('#nope-yes-btn');
        await expect(nopeYesBtn).toBeDisabled();
        await expect(nopeYesBtn).toHaveText('No Nope Card');

        await page.evaluate(() => {
            if (window.Nope && window.Nope.isNopeWindowActive()) {
                window.Nope.closeNopeWindow();
            }
        });
    });

    test('Nope button is enabled when human has a Nope card', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const human = state.players.find((p) => p.isHuman);
                if (human) {
                    human.hand = [
                        {
                            instanceId: 'h-nope-1',
                            type: 'nope',
                            emoji: '🚫',
                            name: 'Nope',
                            cornerIcon: null
                        }
                    ];
                }
            });
            window.UIRenderer.forceRender();
        });
        await page.waitForTimeout(200);

        await page.evaluate(() => {
            window.Nope.openNopeWindow({
                type: 'card',
                playerId: 1,
                cards: [
                    {
                        type: 'attack',
                        instanceId: 'ai1-attack-2',
                        emoji: '⚡',
                        name: 'Attack',
                        cornerIcon: null
                    }
                ],
                description: 'AI plays Attack',
                resolver: () => {}
            });
        });

        const nopeModal = page.locator('#nope-modal');
        await expect(nopeModal).toHaveClass(/modal--active/, {timeout: 2000});

        const nopeYesBtn = page.locator('#nope-yes-btn');
        await expect(nopeYesBtn).toBeEnabled();
        await expect(nopeYesBtn).toHaveText('Nope!');

        await page.evaluate(() => {
            if (window.Nope && window.Nope.isNopeWindowActive()) {
                window.Nope.closeNopeWindow();
            }
        });
    });

    test('nope window is skipped entirely when no players can nope', async ({page}) => {
        await gotoGame(page);
        await startGame(page, {playerCount: 2, gameMode: 'ai'});
        await waitForHumanTurn(page);

        await page.evaluate(() => {
            window.GameState.mutate(function (state) {
                const human = state.players.find((p) => p.isHuman);
                if (human) {
                    human.hand = [
                        {
                            instanceId: 'h-skip-2',
                            type: 'skip',
                            emoji: '⏭️',
                            name: 'Skip',
                            cornerIcon: null
                        }
                    ];
                }
            });
            window.UIRenderer.forceRender();
        });
        await page.waitForTimeout(200);

        const result = await page.evaluate(() => {
            let resolverCalled = false;
            window.Nope.openNopeWindow({
                type: 'card',
                playerId: 1,
                cards: [
                    {
                        type: 'attack',
                        instanceId: 'ai1-attack-3',
                        emoji: '⚡',
                        name: 'Attack',
                        cornerIcon: null
                    }
                ],
                description: 'AI plays Attack',
                resolver: () => {
                    resolverCalled = true;
                }
            });
            return {
                resolverCalled: resolverCalled,
                nopeWindowActive: window.Nope.isNopeWindowActive()
            };
        });

        expect(result.resolverCalled).toBe(true);
        expect(result.nopeWindowActive).toBe(false);

        const nopeModal = page.locator('#nope-modal');
        await expect(nopeModal).not.toHaveClass(/modal--active/);
    });
});
