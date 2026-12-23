import {describe, it, expect} from 'vitest';
import ASSETS from '../../js/modules/00-assets.js';
import {playerAvatarIndex} from '../../js/modules/10-ui-renderer.js';

describe('Module 10 — Player avatar assignment (#177)', () => {
    it('assigns the manifest entry matching each player index', () => {
        for (let index = 0; index < ASSETS.avatars.length; index++) {
            expect(playerAvatarIndex(index)).toBe(index);
        }
    });

    it('wraps past the end of the manifest with modulo arithmetic', () => {
        const count = ASSETS.avatars.length;
        expect(playerAvatarIndex(count)).toBe(0);
        expect(playerAvatarIndex(count + 1)).toBe(1);
        expect(playerAvatarIndex(count * 3 + 4)).toBe(4);
    });

    it('stays inside the manifest for every supported player count', () => {
        for (let index = 0; index < 5; index++) {
            const assigned = playerAvatarIndex(index);
            expect(assigned).toBeGreaterThanOrEqual(0);
            expect(assigned).toBeLessThan(ASSETS.avatars.length);
            expect(ASSETS.avatars[assigned]).toBeDefined();
        }
    });

    it('reads the manifest only, so the same index always maps to the same art', () => {
        expect(playerAvatarIndex(2)).toBe(playerAvatarIndex(2));
        expect(ASSETS.avatars[playerAvatarIndex(2)].src).toMatch(/assets\/avatars\/avatar_/);
    });
});
