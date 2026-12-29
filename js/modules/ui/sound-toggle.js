// Sound toggle button: creation, binding and muted-state affordance.

import {Sound} from '../16-sound.js';
import {dom, uiRenderState} from './context.js';

const SOUND_TOGGLE_LABELS = Object.freeze({
    on: 'Sound',
    muted: 'Muted'
});

/**
 * Map the sound manager's mute state to everything the toggle shows.
 * @param {boolean} muted - Whether sound is muted
 * @returns {{label: string, active: boolean, ariaPressed: string, title: string}}
 */
function getSoundToggleState(muted) {
    const isMuted = Boolean(muted);
    return {
        label: isMuted ? SOUND_TOGGLE_LABELS.muted : SOUND_TOGGLE_LABELS.on,
        active: isMuted,
        ariaPressed: String(isMuted),
        title: isMuted ? 'Unmute sound effects' : 'Mute sound effects'
    };
}

function syncSoundToggle() {
    if (!dom.soundToggle) return;

    const toggleState = getSoundToggleState(Sound.isMuted());
    dom.soundToggle.classList.toggle('sound-toggle--active', toggleState.active);
    dom.soundToggle.setAttribute('aria-pressed', toggleState.ariaPressed);
    dom.soundToggle.setAttribute('aria-label', toggleState.title);
    dom.soundToggle.title = toggleState.title;
    dom.soundToggle.textContent = toggleState.label;
}

function handleSoundToggleClick() {
    Sound.setMuted(!Sound.isMuted());
    syncSoundToggle();
}

function createSoundToggle() {
    const header = document.querySelector('.game-header');
    if (!header) return null;

    const button = document.createElement('button');
    button.id = 'sound-toggle';
    button.className = 'sound-toggle';
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    header.appendChild(button);
    return button;
}

export function ensureSoundToggle() {
    dom.soundToggle = dom.soundToggle || document.getElementById('sound-toggle');
    if (!dom.soundToggle) {
        dom.soundToggle = createSoundToggle();
    }
    if (!dom.soundToggle) return;

    if (!uiRenderState.soundToggleBound) {
        dom.soundToggle.addEventListener('click', handleSoundToggleClick);
        uiRenderState.soundToggleBound = true;
    }
    syncSoundToggle();
}
