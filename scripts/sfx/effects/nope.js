export const duration = 260;

export function render(synth) {
    const {createBuffer, addVoice, stepEnvelope} = synth;
    const buffer = createBuffer(duration);

    [0, 140].forEach((startMs) => {
        addVoice(buffer, {
            startMs,
            durationMs: 80,
            frequency: 160,
            shape: 'square',
            amplitude: 0.5,
            envelope: stepEnvelope([1, 0.8, 0.3, 0])
        });
        addVoice(buffer, {
            startMs,
            durationMs: 80,
            frequency: 320,
            shape: 'square',
            amplitude: 0.22,
            envelope: stepEnvelope([1, 0.6, 0])
        });
    });

    return buffer;
}
