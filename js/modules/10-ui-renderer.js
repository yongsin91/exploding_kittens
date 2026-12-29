// Module 10 — UI Renderer aggregator (overview: TECHNICAL.md § Module 10)
// The renderer is split by concern under ./ui/; this module keeps the public
// surface stable for events, flow, AI, online client and unit tests.

export {
    UIRenderer,
    effectScale,
    effectStyle,
    getLogToggleState,
    getOpponents,
    playerAvatarIndex,
    sortHandForDisplay
} from './ui/index.js';
