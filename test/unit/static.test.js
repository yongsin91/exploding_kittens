import {describe, it, expect} from 'vitest';
import path from 'node:path';
import {serveStatic, isClientPath, ROOT} from '../../packages/server/src/static.js';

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

describe('serveStatic — client path allowlist', () => {
    const serverOnly = [
        '/.env',
        '/.git/config',
        '/packages/server/src/index.js',
        '/TECHNICAL.md',
        '/package.json'
    ];

    for (const url of serverOnly) {
        it(`returns 404 for server-only path ${url}`, async () => {
            const res = await serveAsync(url);

            expect(res.status).toBe(404);
            expect(res.headers['Content-Type']).toMatch(/text\/plain/);
            expect(res.body).toBe('Not found');
        });
    }

    const clientPaths = [
        '/index.html',
        '/js/app.js',
        '/styles/main.css',
        '/assets/cards/back.png',
        '/packages/game-core/src/index.js',
        '/SELF_HOSTING.md'
    ];

    for (const url of clientPaths) {
        it(`still serves client path ${url}`, async () => {
            const res = await serveAsync(url);

            expect(res.status).toBe(200);
        });
    }

    it('still serves the root as index.html', async () => {
        const res = await serveAsync('/');

        expect(res.status).toBe(200);
        expect(res.headers['Content-Type']).toMatch(/text\/html/);
    });
});

describe('isClientPath', () => {
    it('accepts the exact client entry files', () => {
        expect(isClientPath('/index.html')).toBe(true);
        expect(isClientPath('/SELF_HOSTING.md')).toBe(true);
    });

    it('accepts files under the client directories only', () => {
        expect(isClientPath('/js/modules/16-sound.js')).toBe(true);
        expect(isClientPath('/styles/effects.css')).toBe(true);
        expect(isClientPath('/assets/avatars/a.png')).toBe(true);
        expect(isClientPath('/packages/game-core/src/deck.js')).toBe(true);
        expect(isClientPath('/packages/game-core/src/../package.json')).toBe(false);
    });

    it('rejects everything else', () => {
        expect(isClientPath('/.env')).toBe(false);
        expect(isClientPath('/js')).toBe(false);
        expect(isClientPath('/package.json')).toBe(false);
        expect(isClientPath('/packages/server/src/static.js')).toBe(false);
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
