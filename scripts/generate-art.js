import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {PixelCanvas} from './art/canvas.js';
import {drawFrame} from './art/frame.js';
import {quantiseCanvas, verifyCanvas, dimensionsFor, encodeCanvas} from './art/verify.js';
import EFFECTS from './art/effects/index.js';
import AVATARS, {AVATAR_SIZE} from './art/avatars/index.js';
import {
    FRAME_WIDTH,
    FRAME_HEIGHT,
    stripDimensions,
    copyFrame,
    isBlankCanvas
} from './art/effects/layout.js';
import {draw as drawBack} from './art/cards/back.js';
import {draw as drawExplodingKitten} from './art/cards/exploding_kitten.js';
import {draw as drawDefuse} from './art/cards/defuse.js';
import {draw as drawNope} from './art/cards/nope.js';
import {draw as drawAttack} from './art/cards/attack.js';
import {draw as drawSkip} from './art/cards/skip.js';
import {draw as drawFavor} from './art/cards/favor.js';
import {draw as drawShuffle} from './art/cards/shuffle.js';
import {draw as drawSeeTheFuture} from './art/cards/see_the_future.js';
import {draw as drawTacocat} from './art/cards/tacocat.js';
import {draw as drawCattermelon} from './art/cards/cattermelon.js';
import {draw as drawHairyPotatoCat} from './art/cards/hairy_potato_cat.js';
import {draw as drawBeardCat} from './art/cards/beard_cat.js';
import {draw as drawRainbowCat} from './art/cards/rainbow_cat.js';

const CARD_WIDTH = 80;
const CARD_HEIGHT = 112;

export const MOTIFS = {
    back: {draw: drawBack},
    exploding_kitten: {draw: drawExplodingKitten},
    defuse: {draw: drawDefuse},
    nope: {draw: drawNope},
    attack: {draw: drawAttack},
    skip: {draw: drawSkip},
    favor: {draw: drawFavor},
    shuffle: {draw: drawShuffle},
    see_the_future: {draw: drawSeeTheFuture},
    tacocat: {draw: drawTacocat},
    cattermelon: {draw: drawCattermelon},
    hairy_potato_cat: {draw: drawHairyPotatoCat},
    beard_cat: {draw: drawBeardCat},
    rainbow_cat: {draw: drawRainbowCat}
};

/**
 * Compose frame + motif and quantise in memory.
 * @param {string} type - Card type id
 * @returns {import('./art/canvas.js').PixelCanvas} Finished canvas
 */
export function composeCard(type) {
    const motif = MOTIFS[type];

    if (!motif) {
        throw new Error(`unknown card type: ${type}`);
    }

    const canvas = new PixelCanvas(CARD_WIDTH, CARD_HEIGHT);
    drawFrame(canvas);
    motif.draw(canvas);
    quantiseCanvas(canvas);

    return canvas;
}

/**
 * Generate one card, verify the buffer, then write the PNG.
 * @param {string} type - Card type id
 * @param {string} [outDir] - Asset root directory
 * @returns {{type: string, file: string, buffer: Buffer, result: Object}} Write result
 */
export function generateCard(type, outDir = 'assets') {
    const canvas = composeCard(type);
    const file = path.resolve(outDir, 'cards', `${type}.png`);
    const result = verifyCanvas(canvas, dimensionsFor(file));

    if (result.failures.length > 0) {
        return {type, file, buffer: null, result};
    }

    const buffer = encodeCanvas(canvas);
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, buffer);

    return {type, file, buffer, result};
}

/**
 * Compose one effect frame and quantise it in memory.
 * @param {string} name - Effect name
 * @param {number} frame - Zero-based frame index
 * @returns {import('./art/canvas.js').PixelCanvas} Finished frame canvas
 */
export function composeEffectFrame(name, frame) {
    const effect = EFFECTS[name];

    if (!effect) {
        throw new Error(`unknown effect: ${name}`);
    }

    const canvas = new PixelCanvas(FRAME_WIDTH, FRAME_HEIGHT);
    effect.draw(canvas, frame, effect.frames);
    quantiseCanvas(canvas);

    return canvas;
}

/**
 * Compose a full horizontal effect strip and verify every frame.
 * @param {string} name - Effect name
 * @returns {{canvas: import('./art/canvas.js').PixelCanvas, failures: string[], result: Object}} Strip and checks
 */
export function composeEffectStrip(name) {
    const effect = EFFECTS[name];

    if (!effect) {
        throw new Error(`unknown effect: ${name}`);
    }

    const dimensions = stripDimensions(effect.frames);
    const strip = new PixelCanvas(dimensions.width, dimensions.height);
    const failures = [];

    for (let frame = 0; frame < effect.frames; frame += 1) {
        const canvas = composeEffectFrame(name, frame);
        const blank = isBlankCanvas(canvas);
        const isLast = frame === effect.frames - 1;

        if (blank && !isLast) {
            failures.push(`frame ${frame} is blank`);
        }

        if (!blank) {
            const frameResult = verifyCanvas(canvas, {width: FRAME_WIDTH, height: FRAME_HEIGHT});
            frameResult.failures.forEach((failure) => failures.push(`frame ${frame}: ${failure}`));
        }

        copyFrame(strip, canvas, frame);
    }

    const result = verifyCanvas(strip, dimensions);

    return {canvas: strip, failures: [...failures, ...result.failures], result};
}

/**
 * Generate one effect sheet, verify the buffer, then write the PNG.
 * @param {string} name - Effect name
 * @param {string} [outDir] - Asset root directory
 * @returns {{name: string, file: string, buffer: Buffer|null, result: Object}} Write result
 */
/**
 * Generate one effect sheet, verify the buffer, then write the PNG.
 * @param {string} name - Effect name
 * @param {string} [outDir] - Asset root directory
 * @returns {{name: string, file: string, buffer: Buffer|null, result: Object}} Write result
 */
export function generateEffect(name, outDir = 'assets') {
    const file = path.resolve(outDir, 'effects', `${name}.png`);
    const {canvas, failures, result} = composeEffectStrip(name);

    if (failures.length > 0) {
        return {name, file, buffer: null, result: {...result, failures}};
    }

    const buffer = encodeCanvas(canvas);
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, buffer);

    return {name, file, buffer, result};
}

/**
 * Compose one avatar and quantise it in memory.
 * @param {number} index - One-based avatar index
 * @returns {import('./art/canvas.js').PixelCanvas} Finished avatar canvas
 */
export function composeAvatar(index) {
    const avatar = AVATARS.find((candidate) => candidate.index === index);

    if (!avatar) {
        throw new Error(`unknown avatar: ${index}`);
    }

    const canvas = new PixelCanvas(AVATAR_SIZE, AVATAR_SIZE);
    avatar.draw(canvas);
    canvas.outline();
    quantiseCanvas(canvas);

    return canvas;
}

/**
 * Generate one avatar, verify the buffer, then write the PNG.
 * @param {number} index - One-based avatar index
 * @param {string} [outDir] - Asset root directory
 * @returns {{index: number, file: string, buffer: Buffer|null, result: Object}} Write result
 */
export function generateAvatar(index, outDir = 'assets') {
    const canvas = composeAvatar(index);
    const file = path.resolve(outDir, 'avatars', `avatar_${index}.png`);
    const result = verifyCanvas(canvas, {width: AVATAR_SIZE, height: AVATAR_SIZE});

    if (result.failures.length > 0) {
        return {index, file, buffer: null, result};
    }

    const buffer = encodeCanvas(canvas);
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, buffer);

    return {index, file, buffer, result};
}

function parseArgs(argv) {
    const args = argv.slice();
    let outDir = 'assets';
    let target = null;

    while (args.length > 0) {
        const arg = args.shift();

        if (arg === '--out') {
            outDir = args.shift();
            if (!outDir) {
                throw new Error('--out requires a directory');
            }
        } else if (arg.startsWith('--out=')) {
            outDir = arg.slice('--out='.length);
        } else if (!target) {
            target = arg;
        }
    }

    return {target, outDir};
}

function main(argv) {
    let options;

    try {
        options = parseArgs(argv);
    } catch (error) {
        process.stderr.write(`generate-art: ${error.message}\n`);
        process.exitCode = 1;
        return;
    }

    const {target, outDir} = options;

    if (!target) {
        process.stderr.write(
            'usage: node scripts/generate-art.js back|<card>|effects|avatars|all [--out DIR]\n'
        );
        process.exitCode = 1;
        return;
    }

    const wantsEffects = target === 'effects' || target === 'all';
    const wantsAvatars = target === 'avatars' || target === 'all';
    const cardTargets =
        target === 'all' ? Object.keys(MOTIFS) : wantsEffects || wantsAvatars ? [] : [target];
    let failed = 0;

    cardTargets.forEach((type) => {
        if (!MOTIFS[type]) {
            process.stderr.write(`generate-art: unknown card type: ${type}\n`);
            failed += 1;
            return;
        }

        const {file, result, buffer} = generateCard(type, outDir);

        if (!buffer) {
            failed += 1;
            process.stdout.write(`✗ ${file}\n`);
            result.failures.forEach((failure) => process.stdout.write(`  - ${failure}\n`));
            return;
        }

        process.stdout.write(
            `✓ ${file} (${CARD_WIDTH}×${CARD_HEIGHT}, ${result.colourCount} colours)\n`
        );
    });

    if (wantsEffects) {
        Object.keys(EFFECTS).forEach((name) => {
            const {file, result, buffer} = generateEffect(name, outDir);

            if (!buffer) {
                failed += 1;
                process.stdout.write(`✗ ${file}\n`);
                result.failures.forEach((failure) => process.stdout.write(`  - ${failure}\n`));
                return;
            }

            process.stdout.write(
                `✓ ${file} (${result.colourCount} colours, ${EFFECTS[name].frames} frames)\n`
            );
        });
    }

    if (wantsAvatars) {
        AVATARS.forEach(({index}) => {
            const {file, result, buffer} = generateAvatar(index, outDir);

            if (!buffer) {
                failed += 1;
                process.stdout.write(`✗ ${file}\n`);
                result.failures.forEach((failure) => process.stdout.write(`  - ${failure}\n`));
                return;
            }

            process.stdout.write(
                `✓ ${file} (${AVATAR_SIZE}×${AVATAR_SIZE}, ${result.colourCount} colours)\n`
            );
        });
    }

    if (failed > 0) {
        process.exitCode = 1;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main(process.argv.slice(2));
}
