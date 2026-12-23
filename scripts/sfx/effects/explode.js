export const duration = 700;

export function render(synth) {
    const {createBuffer, addVoice, stepEnvelope} = synth;
    const buffer = createBuffer(duration);

    addVoice(buffer, {
        startMs: 0,
        durationMs: 450,
        frequency: 440,
        shape: 'noise',
        amplitude: 0.7,
        seed: 7,
        envelope: stepEnvelope([1, 0.9, 0.8, 0.6, 0.4, 0.2, 0])
    });
    addVoice(buffer, {
        startMs: 30,
        durationMs: 300,
        frequency: 330,
        shape: 'noise',
        amplitude: 0.35,
        seed: 19,
        envelope: stepEnvelope([0.8, 0.6, 0.4, 0.1, 0])
    });
    addVoice(buffer, {
        startMs: 0,
        durationMs: 620,
        frequency: 300,
        endFrequency: 55,
        shape: 'square',
        amplitude: 0.45,
        envelope: stepEnvelope([1, 0.9, 0.7, 0.5, 0.3, 0.15, 0])
    });

    return buffer;
}
