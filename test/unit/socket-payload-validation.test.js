import {describe, it, expect} from 'vitest';
import {
    validHostPayload,
    validJoinPayload,
    validRejoinPayload,
    validIntentPayload,
    resolveIntent
} from '../../packages/server/src/validate.js';

const HOSTILE_VALUE = {toString: 1};

describe('socket payload validation', () => {
    describe('host', () => {
        it('accepts an object with a string name', () => {
            expect(validHostPayload({name: 'Alice'})).toBe(true);
        });

        it.each([null, undefined, [], 'Alice', 42])('rejects non-object payload %p', (payload) => {
            expect(validHostPayload(payload)).toBe(false);
        });

        it('rejects a name that is not a string', () => {
            expect(validHostPayload({name: HOSTILE_VALUE})).toBe(false);
        });

        it('rejects a missing name', () => {
            expect(validHostPayload({})).toBe(false);
        });
    });

    describe('join', () => {
        it('accepts string code and name', () => {
            expect(validJoinPayload({code: 'ABCD', name: 'Bob'})).toBe(true);
        });

        it.each([null, [], 'join', 7])('rejects non-object payload %p', (payload) => {
            expect(validJoinPayload(payload)).toBe(false);
        });

        it.each([
            {code: 123, name: 'Bob'},
            {code: 'ABCD', name: HOSTILE_VALUE},
            {code: 'ABCD'},
            {name: 'Bob'}
        ])('rejects malformed fields %p', (payload) => {
            expect(validJoinPayload(payload)).toBe(false);
        });
    });

    describe('rejoin', () => {
        it('accepts a string token', () => {
            expect(validRejoinPayload({token: 'abc123'})).toBe(true);
        });

        it.each([null, [], 'abc123', 9])('rejects non-object payload %p', (payload) => {
            expect(validRejoinPayload(payload)).toBe(false);
        });

        it('rejects a non-string token', () => {
            expect(validRejoinPayload({token: HOSTILE_VALUE})).toBe(false);
        });

        it('rejects a missing token', () => {
            expect(validRejoinPayload({})).toBe(false);
        });
    });

    describe('intent', () => {
        it('accepts a string type', () => {
            expect(validIntentPayload({type: 'draw'})).toBe(true);
        });

        it.each([null, [], 'draw', 3])('rejects non-object payload %p', (payload) => {
            expect(validIntentPayload(payload)).toBe(false);
        });

        it('rejects a non-string type', () => {
            expect(validIntentPayload({type: HOSTILE_VALUE})).toBe(false);
        });

        it('rejects a missing type', () => {
            expect(validIntentPayload({})).toBe(false);
        });
    });
});

describe('intent dispatch lookup', () => {
    const intents = {
        draw: () => 'drew',
        'play-card': () => 'played'
    };

    it('resolves a known intent type to its handler', () => {
        expect(resolveIntent(intents, 'draw')).toBe(intents.draw);
        expect(resolveIntent(intents, 'play-card')).toBe(intents['play-card']);
    });

    it.each(['constructor', 'toString', 'hasOwnProperty', 'valueOf', '__proto__'])(
        'does not resolve the inherited property %p',
        (type) => {
            expect(resolveIntent(intents, type)).toBeNull();
        }
    );

    it('returns null for an unknown intent type', () => {
        expect(resolveIntent(intents, 'nope-not-real')).toBeNull();
    });
});
