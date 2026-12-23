export const duration = 720;

const NOTES = [
    {startMs: 0, durationMs: 220, frequency: 523},
    {startMs: 220, durationMs: 220, frequency: 659},
    {startMs: 440, durationMs: 280, frequency: 784}
];

export function render(synth) {
    const {createBuffer, addVoice, stepEnvelope} = synth;
    const buffer = createBuffer(duration);

    NOTES.forEach(({startMs, durationMs, frequency}) => {
        addVoice(buffer, {
            startMs,
            durationMs,
            frequency,
            shape: 'square',
            amplitude: 0.35,
            envelope: stepEnvelope([0.7, 1, 0.8, 0.6, 0.3, 0])
        });
        addVoice(buffer, {
            startMs,
            durationMs,
            frequency: frequency * 2,
            shape: 'triangle',
            amplitude: 0.14,
            envelope: stepEnvelope([1, 0.6, 0.3, 0])
        });
    });

    return buffer;
}
