// Static file server — serves the existing client (index.html, js/, styles/,
// assets/) from the repo root, plus the game-core source referenced by the
// browser import map. Deliberately dependency-free (no express): one port,
// one process, minimal surface.

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ROOT_WITH_SEP = ROOT + path.sep;

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.wav': 'audio/wav',
    '.woff2': 'font/woff2',
    '.hex': 'text/plain; charset=utf-8',
    '.md': 'text/plain; charset=utf-8'
};

const CLIENT_FILES = new Set(['/index.html', '/SELF_HOSTING.md']);
const CLIENT_PREFIXES = ['/js/', '/styles/', '/assets/', '/packages/game-core/src/'];

// Only the paths the browser client actually references are servable; the
// rest of the repo (server source, .env, .git, docs) stays private even when
// the server runs directly from a working tree.
function isClientPath(urlPath) {
    const normalized = path.posix.normalize(urlPath);
    if (CLIENT_FILES.has(normalized)) return true;
    return CLIENT_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function notFound(res) {
    res.writeHead(404, {'Content-Type': 'text/plain'});
    res.end('Not found');
}

// The client only needs to READ files from ROOT; path traversal is blocked
// by resolving and asserting the prefix.
function serveStatic(req, res) {
    let urlPath;
    try {
        urlPath = decodeURIComponent(req.url.split('?')[0]);
    } catch (err) {
        if (err instanceof URIError) {
            res.writeHead(400, {'Content-Type': 'text/plain'});
            res.end('Bad request');
            return;
        }
        throw err;
    }
    if (urlPath === '/') urlPath = '/index.html';

    const filePath = path.resolve(ROOT, '.' + urlPath);
    if (!filePath.startsWith(ROOT_WITH_SEP)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }

    if (!isClientPath(urlPath)) {
        notFound(res);
        return;
    }

    fs.readFile(filePath, (err, data) => {
        if (err) {
            notFound(res);
            return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Cache-Control': 'no-cache'
        });
        res.end(data);
    });
}

export {serveStatic, isClientPath, ROOT};
