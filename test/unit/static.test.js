import {describe, it, expect} from 'vitest';
import path from 'node:path';
import {serveStatic, ROOT} from '../../packages/server/src/static.js';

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

describe('serveStatic — prefix guard', () => {
    const siblingName = path.basename(ROOT) + '_private';

    it('returns 403 for a path resolving into a sibling folder sharing the ROOT prefix', async () => {
        const res = await serveAsync(`/..%2F${siblingName}%2Fs.txt`);

        expect(res.status).toBe(403);
    });

    it('returns 403 for a path escape via ../', async () => {
        const res = await serveAsync('/../package.json');

        expect(res.status).toBe(403);
    });
});
