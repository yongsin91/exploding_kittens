export const duration = 420;

const NOTES = [392, 494, 587, 698, 784, 698, 587, 494];

export function render(synth) {
    const {createBuffer, addVoice, stepEnvelope} = synth;
    const buffer = createBuffer(duration);

    NOTES.forEach((frequency, index) => {
        addVoice(buffer, {
            startMs: index * 45,
            durationMs: 60,
            frequency,
            shape: 'square',
            amplitude: 0.22,
            envelope: stepEnvelope([1, 0.6, 0])
        });
    });

    return buffer;
}
