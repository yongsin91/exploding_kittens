import {describe, it, expect} from 'vitest';
import {serveStatic} from '../../packages/server/src/static.js';

function fakeRes(onEnd) {
    return {
        status: null,
        headers: null,
        body: null,
        writeHead(code, headers) {
            this.status = code;
            this.headers = headers;
        },
        end(body) {
            this.body = body;
            if (onEnd) onEnd();
        }
    };
}

function serveAsync(url) {
    return new Promise((resolve) => {
        const res = fakeRes(() => resolve(res));
        serveStatic({url}, res);
    });
}

describe('serveStatic — request path decoding', () => {
    it('returns 400 instead of throwing on an undecodable path', () => {
        const res = fakeRes();

        expect(() => serveStatic({url: '/%'}, res)).not.toThrow();
        expect(res.status).toBe(400);
        expect(res.headers['Content-Type']).toMatch(/text\/plain/);
        expect(res.body).toBeTruthy();
    });

    it('serves a valid percent-encoded path without throwing', async () => {
        const res = await serveAsync('/a%20b');

        expect(res.status).toBe(404);
    });

    it('serves a normal file path', async () => {
        const res = await serveAsync('/js/app.js');

        expect(res.status).toBe(200);
    });
});
