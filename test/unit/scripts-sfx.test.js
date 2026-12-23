import {describe, it, expect} from 'vitest';
import {
    SAMPLE_RATE,
    WAV_HEADER_BYTES,
    samplesFor,
    durationMs,
    createBuffer,
    stepEnvelope,
    adsrEnvelope,
    amplitudeAt,
    squareAt,
    triangleAt,
    noiseAt,
    addVoice,
    toWav,
    parseWav
} from '../../scripts/sfx/synth.js';

describe('scripts/sfx/synth.js — timing helpers', () => {
    it('uses a mono 22050 Hz sample rate', () => {
        expect(SAMPLE_RATE).toBe(22050);
    });

    it('converts milliseconds to whole samples and back', () => {
        expect(samplesFor(1000)).toBe(22050);
        expect(samplesFor(500)).toBe(11025);
        expect(samplesFor(0)).toBe(1);
        expect(durationMs(22050)).toBeCloseTo(1000, 6);
        expect(durationMs(samplesFor(250))).toBeCloseTo(250, 1);
    });

    it('creates zero-filled mono buffers of the requested duration', () => {
        const buffer = createBuffer(100);

        expect(buffer).toHaveLength(samplesFor(100));
        expect(buffer.every((sample) => sample === 0)).toBe(true);
    });
});

describe('scripts/sfx/synth.js — stepped envelopes', () => {
    it('wraps a level list in a frozen step envelope', () => {
        const envelope = stepEnvelope([1, 0.5, 0]);

        expect(envelope.levels).toEqual([1, 0.5, 0]);
        expect(envelope.steps).toBe(3);
        expect(Object.isFrozen(envelope)).toBe(true);
        expect(Object.isFrozen(envelope.levels)).toBe(true);
        expect(() => stepEnvelope([])).toThrow();
    });

    it('samples envelopes as step functions, not ramps', () => {
        const envelope = stepEnvelope([1, 0.5, 0]);

        expect(amplitudeAt(envelope, 0, 30)).toBe(1);
        expect(amplitudeAt(envelope, 9, 30)).toBe(1);
        expect(amplitudeAt(envelope, 10, 30)).toBe(0.5);
        expect(amplitudeAt(envelope, 19, 30)).toBe(0.5);
        expect(amplitudeAt(envelope, 20, 30)).toBe(0);
        expect(amplitudeAt(envelope, 29, 30)).toBe(0);
    });

    it('builds an attack/sustain/decay envelope with discrete steps', () => {
        const envelope = adsrEnvelope({
            attackSteps: 2,
            sustainSteps: 2,
            decaySteps: 2,
            peak: 1,
            sustain: 0.6,
            end: 0
        });

        expect(envelope.steps).toBe(6);
        expect(envelope.levels).toHaveLength(6);
        expect(envelope.levels[1]).toBe(1);
        expect(envelope.levels[2]).toBe(0.6);
        expect(envelope.levels[3]).toBe(0.6);
        expect(envelope.levels[5]).toBe(0);
        expect(envelope.levels[0]).toBeGreaterThan(0);
        expect(envelope.levels[0]).toBeLessThan(1);
        expect(envelope.levels[4]).toBeGreaterThan(0);
        expect(envelope.levels[4]).toBeLessThan(0.6);
    });
});

describe('scripts/sfx/synth.js — voices', () => {
    it('produces square and triangle waveforms bounded to [-1, 1]', () => {
        for (let i = 0; i < 64; i += 1) {
            const phase = i / 64;
            expect(squareAt(phase)).toBe(phase < 0.5 ? 1 : -1);
            expect(Math.abs(triangleAt(phase))).toBeLessThanOrEqual(1);
        }
        expect(triangleAt(0)).toBeCloseTo(-1, 6);
        expect(triangleAt(0.5)).toBeCloseTo(1, 6);
    });

    it('produces deterministic noise that varies with seed', () => {
        expect(noiseAt(1, 10)).toBe(noiseAt(1, 10));
        expect(noiseAt(1, 10)).not.toBe(noiseAt(2, 10));
        expect(Math.abs(noiseAt(7, 3))).toBeLessThanOrEqual(1);
    });

    it('mixes a voiced envelope into a buffer and leaves neighbouring samples alone', () => {
        const buffer = createBuffer(100);
        addVoice(buffer, {
            startMs: 10,
            durationMs: 50,
            frequency: 440,
            shape: 'square',
            amplitude: 0.5,
            envelope: stepEnvelope([1, 0.5, 0])
        });

        const start = samplesFor(10);
        const end = start + samplesFor(50);
        const voiced = buffer.slice(start, end);

        expect(voiced.some((sample) => sample !== 0)).toBe(true);
        expect(voiced.every((sample) => Math.abs(sample) <= 0.5)).toBe(true);
        expect(buffer.slice(0, start).every((sample) => sample === 0)).toBe(true);
        expect(buffer.slice(end).every((sample) => sample === 0)).toBe(true);
    });

    it('glides from a start frequency to an end frequency', () => {
        const buffer = createBuffer(50);
        addVoice(buffer, {
            startMs: 0,
            durationMs: 50,
            frequency: 880,
            endFrequency: 220,
            shape: 'triangle',
            envelope: stepEnvelope([1])
        });

        expect(buffer.some((sample) => sample > 0)).toBe(true);
        expect(buffer.some((sample) => sample < 0)).toBe(true);
    });
});

describe('scripts/sfx/synth.js — WAV encoding', () => {
    it('writes a 44-byte RIFF/WAVE header with mono 16-bit PCM', () => {
        const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
        const wav = toWav(samples);

        expect(WAV_HEADER_BYTES).toBe(44);
        expect(wav).toHaveLength(WAV_HEADER_BYTES + samples.length * 2);
        expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
        expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
        expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
        expect(wav.toString('ascii', 12, 16)).toBe('fmt ');
        expect(wav.readUInt32LE(16)).toBe(16);
        expect(wav.readUInt16LE(20)).toBe(1);
        expect(wav.readUInt16LE(22)).toBe(1);
        expect(wav.readUInt32LE(24)).toBe(SAMPLE_RATE);
        expect(wav.readUInt32LE(28)).toBe(SAMPLE_RATE * 2);
        expect(wav.readUInt16LE(32)).toBe(2);
        expect(wav.readUInt16LE(34)).toBe(16);
        expect(wav.toString('ascii', 36, 40)).toBe('data');
        expect(wav.readUInt32LE(40)).toBe(samples.length * 2);
    });

    it('round-trips known samples through 16-bit little-endian PCM', () => {
        const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
        const parsed = parseWav(toWav(samples));

        expect(parsed.sampleRate).toBe(SAMPLE_RATE);
        expect(parsed.channels).toBe(1);
        expect(parsed.bitsPerSample).toBe(16);
        expect(parsed.sampleCount).toBe(samples.length);
        expect(parsed.dataBytes).toBe(samples.length * 2);
        expect(parsed.durationMs).toBeCloseTo(durationMs(samples.length), 6);
        expect(Array.from(parsed.pcm)).toEqual([0, 16384, -16384, 32767, -32767]);
    });

    it('clamps out-of-range samples instead of wrapping', () => {
        const parsed = parseWav(toWav(new Float32Array([2, -2])));

        expect(Array.from(parsed.pcm)).toEqual([32767, -32767]);
    });

    it('rejects data that is not a RIFF/WAVE file', () => {
        const broken = toWav(new Float32Array([0, 0]));

        broken.write('NOPE', 0, 'ascii');
        expect(() => parseWav(broken)).toThrow(/RIFF/);
    });

    it('rejects non-16-bit PCM files', () => {
        const broken = toWav(new Float32Array([0, 0]));

        broken.writeUInt16LE(8, 34);
        expect(() => parseWav(broken)).toThrow(/16-bit/);
    });
});
