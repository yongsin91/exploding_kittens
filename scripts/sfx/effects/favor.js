export const duration = 320;

export function render(synth) {
    const {createBuffer, addVoice, stepEnvelope} = synth;
    const buffer = createBuffer(duration);

    addVoice(buffer, {
        startMs: 0,
        durationMs: 170,
        frequency: 523,
        shape: 'triangle',
        amplitude: 0.35,
        envelope: stepEnvelope([1, 0.8, 0.5, 0.2, 0])
    });
    addVoice(buffer, {
        startMs: 140,
        durationMs: 180,
        frequency: 784,
        shape: 'triangle',
        amplitude: 0.32,
        envelope: stepEnvelope([1, 0.7, 0.5, 0.2, 0])
    });

    return buffer;
}
