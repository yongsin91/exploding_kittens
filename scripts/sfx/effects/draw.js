export const duration = 150;

export function render(synth) {
    const {createBuffer, addVoice, stepEnvelope} = synth;
    const buffer = createBuffer(duration);

    addVoice(buffer, {
        startMs: 0,
        durationMs: duration,
        frequency: 440,
        endFrequency: 880,
        shape: 'square',
        amplitude: 0.45,
        envelope: stepEnvelope([0.6, 1, 0.8, 0.4, 0])
    });
    addVoice(buffer, {
        startMs: 40,
        durationMs: 80,
        frequency: 1320,
        shape: 'triangle',
        amplitude: 0.18,
        envelope: stepEnvelope([1, 0.5, 0])
    });

    return buffer;
}
