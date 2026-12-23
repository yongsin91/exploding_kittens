import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import * as synth from './sfx/synth.js';
import * as draw from './sfx/effects/draw.js';
import * as play from './sfx/effects/play.js';
import * as explode from './sfx/effects/explode.js';
import * as defuse from './sfx/effects/defuse.js';
import * as nope from './sfx/effects/nope.js';
import * as shuffle from './sfx/effects/shuffle.js';
import * as favor from './sfx/effects/favor.js';
import * as win from './sfx/effects/win.js';
import * as lose from './sfx/effects/lose.js';

const DURATION_TOLERANCE = 0.1;

export const EFFECTS = Object.freeze({
    draw,
    play,
    explode,
    defuse,
    nope,
    shuffle,
    favor,
    win,
    lose
});

/**
 * Render one effect, validate the WAV in memory, then write it to disk.
 * @param {string} name - Effect name
 * @param {string} [outDir] - Asset root directory
 * @returns {{name: string, file: string, buffer: Buffer, durationMs: number}} Write result
 */
export function generateSfx(name, outDir = 'assets') {
    const effect = EFFECTS[name];

    if (!effect) {
        throw new Error(`unknown sfx: ${name}`);
    }

    const samples = effect.render(synth);

    if (!samples || samples.length === 0) {
        throw new Error(`${name}: synth produced no samples`);
    }

    const buffer = synth.toWav(samples);
    const parsed = synth.parseWav(buffer);

    if (
        parsed.sampleRate !== synth.SAMPLE_RATE ||
        parsed.channels !== 1 ||
        parsed.bitsPerSample !== 16
    ) {
        throw new Error(`${name}: expected mono 16-bit PCM at ${synth.SAMPLE_RATE} Hz`);
    }
    if (parsed.dataBytes <= 0) {
        throw new Error(`${name}: empty WAV data chunk`);
    }

    const ratio = parsed.durationMs / effect.duration;

    if (ratio < 1 - DURATION_TOLERANCE || ratio > 1 + DURATION_TOLERANCE) {
        throw new Error(
            `${name}: ${parsed.durationMs.toFixed(1)}ms is outside ±10% of ${effect.duration}ms`
        );
    }

    const file = path.resolve(outDir, 'sfx', `${name}.wav`);

    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, buffer);

    return {name, file, buffer, durationMs: parsed.durationMs};
}

function main(argv) {
    const target = argv[0] || 'all';

    if (target !== 'all' && !EFFECTS[target]) {
        process.stderr.write(`generate-sfx: unknown sfx: ${target}\n`);
        process.exitCode = 1;
        return;
    }

    const names = target === 'all' ? Object.keys(EFFECTS) : [target];

    try {
        names.forEach((name) => {
            const result = generateSfx(name);

            process.stdout.write(
                `sfx ${name}: ${result.durationMs.toFixed(1)}ms ${result.buffer.length} bytes -> ${path.relative(process.cwd(), result.file)}\n`
            );
        });
    } catch (error) {
        process.stderr.write(`generate-sfx: ${error.message}\n`);
        process.exitCode = 1;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main(process.argv.slice(2));
}
