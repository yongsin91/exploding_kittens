export const duration = 330;

export function render(synth) {
    const {createBuffer, addVoice, stepEnvelope} = synth;
    const buffer = createBuffer(duration);

    addVoice(buffer, {
        startMs: 0,
        durationMs: 150,
        frequency: 330,
        shape: 'square',
        amplitude: 0.35,
        envelope: stepEnvelope([1, 0.8, 0.5, 0])
    });
    addVoice(buffer, {
        startMs: 150,
        durationMs: 180,
        frequency: 520,
        endFrequency: 620,
        shape: 'square',
        amplitude: 0.4,
        envelope: stepEnvelope([1, 0.8, 0.6, 0.3, 0])
    });

    return buffer;
}
