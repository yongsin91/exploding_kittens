export const duration = 120;

export function render(synth) {
    const {createBuffer, addVoice, stepEnvelope} = synth;
    const buffer = createBuffer(duration);

    addVoice(buffer, {
        startMs: 0,
        durationMs: 100,
        frequency: 220,
        endFrequency: 160,
        shape: 'triangle',
        amplitude: 0.4,
        envelope: stepEnvelope([1, 0.7, 0.4, 0.2, 0])
    });
    addVoice(buffer, {
        startMs: 0,
        durationMs: 60,
        frequency: 110,
        shape: 'square',
        amplitude: 0.2,
        envelope: stepEnvelope([1, 0.5, 0])
    });

    return buffer;
}
