export const duration = 720;

export function render(synth) {
    const {createBuffer, addVoice, stepEnvelope} = synth;
    const buffer = createBuffer(duration);

    addVoice(buffer, {
        startMs: 0,
        durationMs: duration,
        frequency: 392,
        endFrequency: 130,
        shape: 'triangle',
        amplitude: 0.4,
        envelope: stepEnvelope([1, 0.9, 0.8, 0.6, 0.5, 0.3, 0.15, 0])
    });
    addVoice(buffer, {
        startMs: 0,
        durationMs: duration,
        frequency: 196,
        endFrequency: 65,
        shape: 'square',
        amplitude: 0.2,
        envelope: stepEnvelope([1, 0.8, 0.6, 0.4, 0.25, 0.1, 0])
    });

    return buffer;
}
