export const SAMPLE_RATE = 22050;
export const WAV_HEADER_BYTES = 44;

const BITS_PER_SAMPLE = 16;
const CHANNELS = 1;
const PCM_FORMAT = 1;
const MAX_INT16 = 32767;

/**
 * Convert a duration in milliseconds to a whole number of samples (at least one).
 * @param {number} ms - Duration in milliseconds
 * @param {number} [sampleRate] - Samples per second
 * @returns {number} Sample count
 */
export function samplesFor(ms, sampleRate = SAMPLE_RATE) {
    return Math.max(1, Math.round((ms * sampleRate) / 1000));
}

/**
 * Convert a sample count to milliseconds.
 * @param {number} sampleCount - Number of samples
 * @param {number} [sampleRate] - Samples per second
 * @returns {number} Duration in milliseconds
 */
export function durationMs(sampleCount, sampleRate = SAMPLE_RATE) {
    return (sampleCount / sampleRate) * 1000;
}

/**
 * Allocate a silent mono buffer of the requested duration.
 * @param {number} ms - Duration in milliseconds
 * @returns {Float32Array} Zero-filled samples
 */
export function createBuffer(ms) {
    return new Float32Array(samplesFor(ms));
}

/**
 * Wrap discrete amplitude levels in a frozen step envelope.
 * @param {number[]} levels - Amplitude per step
 * @returns {{levels: Readonly<number[]>, steps: number}} Step envelope
 */
export function stepEnvelope(levels) {
    if (!Array.isArray(levels) || levels.length === 0) {
        throw new Error('stepEnvelope requires at least one level');
    }

    const checked = levels.map((level) => {
        if (typeof level !== 'number' || !Number.isFinite(level)) {
            throw new Error(`stepEnvelope level must be finite: ${level}`);
        }
        return level;
    });

    return Object.freeze({
        levels: Object.freeze(checked),
        steps: checked.length
    });
}

/**
 * Build a chunky attack/sustain/decay step envelope.
 * @param {Object} [options] - Envelope shape
 * @param {number} [options.attackSteps] - Rising steps
 * @param {number} [options.sustainSteps] - Flat steps
 * @param {number} [options.decaySteps] - Falling steps
 * @param {number} [options.peak] - Attack target
 * @param {number} [options.sustain] - Sustain level
 * @param {number} [options.end] - Final level
 * @returns {{levels: Readonly<number[]>, steps: number}} Step envelope
 */
export function adsrEnvelope({
    attackSteps = 1,
    sustainSteps = 1,
    decaySteps = 1,
    peak = 1,
    sustain = 0.6,
    end = 0
} = {}) {
    const levels = [];

    for (let step = 1; step <= attackSteps; step += 1) {
        levels.push((peak * step) / attackSteps);
    }
    for (let step = 0; step < sustainSteps; step += 1) {
        levels.push(sustain);
    }
    for (let step = 1; step <= decaySteps; step += 1) {
        levels.push(sustain + ((end - sustain) * step) / decaySteps);
    }

    return stepEnvelope(levels);
}

/**
 * Read the amplitude of an envelope at a sample position as a step function.
 * @param {{levels: Readonly<number[]>, steps: number}} envelope - Step envelope
 * @param {number} index - Zero-based sample index
 * @param {number} total - Total samples in the step window
 * @returns {number} Amplitude for the current step
 */
export function amplitudeAt(envelope, index, total) {
    if (total <= 0) {
        return envelope.levels[0];
    }

    const step = Math.floor((index / total) * envelope.steps);

    return envelope.levels[Math.max(0, Math.min(envelope.steps - 1, step))];
}

function wrapPhase(phase) {
    return ((phase % 1) + 1) % 1;
}

/**
 * Square waveform sample for a normalised phase.
 * @param {number} phase - Phase (0..1 per cycle)
 * @returns {number} -1 or 1
 */
export function squareAt(phase) {
    return wrapPhase(phase) < 0.5 ? 1 : -1;
}

/**
 * Triangle waveform sample for a normalised phase.
 * @param {number} phase - Phase (0..1 per cycle)
 * @returns {number} Sample in [-1, 1]
 */
export function triangleAt(phase) {
    return 1 - 4 * Math.abs(wrapPhase(phase) - 0.5);
}

/**
 * Deterministic white-noise sample for a seed and sample index.
 * @param {number} seed - Noise seed
 * @param {number} index - Sample index
 * @returns {number} Sample in [-1, 1]
 */
export function noiseAt(seed, index) {
    const value = Math.sin(seed * 127.1 + index * 311.7) * 43758.5453123;

    return (value - Math.floor(value)) * 2 - 1;
}

function sampleVoice(shape, phase, noiseSeed, index) {
    if (shape === 'square') {
        return squareAt(phase);
    }
    if (shape === 'triangle') {
        return triangleAt(phase);
    }
    if (shape === 'noise') {
        return noiseAt(noiseSeed, index);
    }

    throw new Error(`unknown voice shape: ${shape}`);
}

/**
 * Mix one enveloped voice into an existing mono buffer.
 * @param {Float32Array} buffer - Destination buffer
 * @param {Object} voice - Voice description
 * @param {number} voice.startMs - Start offset in milliseconds
 * @param {number} voice.durationMs - Voice duration in milliseconds
 * @param {number} voice.frequency - Starting frequency in hertz
 * @param {number} [voice.endFrequency] - Glide target in hertz
 * @param {string} [voice.shape] - square, triangle or noise
 * @param {number} [voice.amplitude] - Overall gain
 * @param {{levels: Readonly<number[]>, steps: number}} [voice.envelope] - Step envelope
 * @param {number} [voice.seed] - Noise seed
 * @returns {Float32Array} The destination buffer
 */
export function addVoice(
    buffer,
    {
        startMs = 0,
        durationMs: voiceMs,
        frequency = 440,
        endFrequency = frequency,
        shape = 'square',
        amplitude = 1,
        envelope = stepEnvelope([1]),
        seed = 1
    } = {}
) {
    const start = Math.max(0, Math.round((startMs * SAMPLE_RATE) / 1000));
    const length = samplesFor(voiceMs);
    const last = Math.max(1, length - 1);
    let phase = 0;

    for (let index = 0; index < length; index += 1) {
        const target = start + index;

        if (target >= buffer.length) {
            break;
        }

        const frequencyNow = frequency + ((endFrequency - frequency) * index) / last;
        phase += frequencyNow / SAMPLE_RATE;

        const wave = sampleVoice(shape, phase, seed, index);
        const shapeAmplitude = amplitudeAt(envelope, index, length);

        buffer[target] += wave * shapeAmplitude * amplitude;
    }

    return buffer;
}

/**
 * Encode mono float samples as a RIFF/WAVE file with 16-bit little-endian PCM.
 * @param {ArrayLike<number>} samples - Samples in [-1, 1]
 * @param {number} [sampleRate] - Samples per second
 * @returns {Buffer} Complete WAV file bytes
 */
export function toWav(samples, sampleRate = SAMPLE_RATE) {
    const dataBytes = samples.length * 2;
    const buffer = Buffer.alloc(WAV_HEADER_BYTES + dataBytes);

    buffer.write('RIFF', 0, 'ascii');
    buffer.writeUInt32LE(buffer.length - 8, 4);
    buffer.write('WAVE', 8, 'ascii');
    buffer.write('fmt ', 12, 'ascii');
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(PCM_FORMAT, 20);
    buffer.writeUInt16LE(CHANNELS, 22);
    buffer.writeUInt32LE(sampleRate, 24);
    buffer.writeUInt32LE(sampleRate * CHANNELS * (BITS_PER_SAMPLE / 8), 28);
    buffer.writeUInt16LE(CHANNELS * (BITS_PER_SAMPLE / 8), 32);
    buffer.writeUInt16LE(BITS_PER_SAMPLE, 34);
    buffer.write('data', 36, 'ascii');
    buffer.writeUInt32LE(dataBytes, 40);

    for (let index = 0; index < samples.length; index += 1) {
        const clamped = Math.max(-1, Math.min(1, samples[index]));
        const scaled = Math.round(Math.abs(clamped) * MAX_INT16) * Math.sign(clamped);
        buffer.writeInt16LE(scaled, WAV_HEADER_BYTES + index * 2);
    }

    return buffer;
}

/**
 * Parse a RIFF/WAVE file produced by toWav.
 * @param {Buffer} buffer - WAV file bytes
 * @returns {{sampleRate: number, channels: number, bitsPerSample: number, dataBytes: number, sampleCount: number, durationMs: number, pcm: Int16Array}} Parsed file
 */
export function parseWav(buffer) {
    if (buffer.length < WAV_HEADER_BYTES) {
        throw new Error('WAV too short: missing RIFF header');
    }
    if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
        throw new Error('not a RIFF/WAVE file');
    }
    if (buffer.toString('ascii', 12, 16) !== 'fmt ' || buffer.readUInt32LE(16) !== 16) {
        throw new Error('unsupported WAV fmt chunk');
    }
    if (buffer.readUInt16LE(20) !== PCM_FORMAT) {
        throw new Error('unsupported WAV encoding: expected PCM');
    }

    const channels = buffer.readUInt16LE(22);
    const sampleRate = buffer.readUInt32LE(24);
    const bitsPerSample = buffer.readUInt16LE(34);

    if (bitsPerSample !== 16) {
        throw new Error(`unsupported WAV bit depth: expected 16-bit PCM, got ${bitsPerSample}`);
    }
    if (buffer.toString('ascii', 36, 40) !== 'data') {
        throw new Error('missing WAV data chunk');
    }

    const dataBytes = buffer.readUInt32LE(40);

    if (dataBytes === 0 || dataBytes % 2 !== 0) {
        throw new Error(`invalid WAV data chunk size: ${dataBytes}`);
    }
    if (WAV_HEADER_BYTES + dataBytes > buffer.length) {
        throw new Error('truncated WAV data chunk');
    }

    const sampleCount = dataBytes / (CHANNELS * (BITS_PER_SAMPLE / 8));
    const pcm = new Int16Array(sampleCount);

    for (let index = 0; index < sampleCount; index += 1) {
        pcm[index] = buffer.readInt16LE(WAV_HEADER_BYTES + index * 2);
    }

    return {
        sampleRate,
        channels,
        bitsPerSample,
        dataBytes,
        sampleCount,
        durationMs: durationMs(sampleCount, sampleRate),
        pcm
    };
}
