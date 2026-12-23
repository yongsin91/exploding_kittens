import {describe, it, expect} from 'vitest';
import {getFavorTargetDecision} from '../../js/modules/12-events.js';

function player(id, isAlive = true) {
    return {id, isAlive};
}

describe('Module 12 — Favor target decision', () => {
    it('auto-targets the only alive opponent in a 2-player game', () => {
        const decision = getFavorTargetDecision([player(0), player(1)], 0);

        expect(decision.eligibleTargets.map((p) => p.id)).toEqual([1]);
        expect(decision.shouldAutoTarget).toBe(true);
        expect(decision.autoTargetId).toBe(1);
    });

    it('opens the modal when 3+ players are alive', () => {
        const decision = getFavorTargetDecision([player(0), player(1), player(2)], 0);

        expect(decision.eligibleTargets.map((p) => p.id)).toEqual([1, 2]);
        expect(decision.shouldAutoTarget).toBe(false);
        expect(decision.autoTargetId).toBeNull();
    });

    it('excludes the requester themselves from eligible targets', () => {
        const decision = getFavorTargetDecision([player(0), player(1)], 1);

        expect(decision.eligibleTargets.map((p) => p.id)).toEqual([0]);
        expect(decision.autoTargetId).toBe(0);
    });

    it('ignores dead opponents when deciding to auto-target', () => {
        const decision = getFavorTargetDecision([player(0), player(1, false), player(2)], 0);

        expect(decision.eligibleTargets.map((p) => p.id)).toEqual([2]);
        expect(decision.shouldAutoTarget).toBe(true);
        expect(decision.autoTargetId).toBe(2);
    });

    it('does not auto-target when no alive opponents remain', () => {
        const decision = getFavorTargetDecision([player(0), player(1, false)], 0);

        expect(decision.eligibleTargets).toEqual([]);
        expect(decision.shouldAutoTarget).toBe(false);
        expect(decision.autoTargetId).toBeNull();
    });
});
