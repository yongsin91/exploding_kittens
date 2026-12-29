// UI renderer entry point: public surface, initialization and DOM selectors.

import {debug, GameState} from '@ek/game-core';
import {cacheDOM, dom, getOpponents, setViewerPlayerId} from './context.js';
import {renderCard, renderCardBack, renderDeckBack} from './cards.js';
import {playEffect} from './effects.js';
import {renderModalTitleIcons} from './modals.js';
import {setLogDrawer, toggleLogDrawer} from './log.js';
import {ensureSoundToggle} from './sound-toggle.js';
import {render, renderTableBackground} from './screens.js';

debug('[Module 10: UI Renderer] Loading...');

function init() {
    cacheDOM();
    // Titles are static in index.html; the pixel icons come from the manifest.
    renderModalTitleIcons();
    if (dom.logToggle) {
        dom.logToggle.addEventListener('click', toggleLogDrawer);
    }
    ensureSoundToggle();
    // Sync the resting (closed) label/aria with the initial drawer state.
    setLogDrawer(false);
    renderDeckBack();
    renderTableBackground();
    GameState.subscribe(render);
    debug('[Module 10] Subscribed to GameState changes');
}

function getDefusePosition() {
    if (dom.defusePositionSlider) {
        return parseInt(dom.defusePositionSlider.value, 10);
    }
    return 0;
}

function getSelectedComboCards() {
    if (!dom.comboCardSelector) return [];
    const selected = dom.comboCardSelector.querySelectorAll('.card--selected');
    return Array.from(selected)
        .map(function (el) {
            return el.dataset.instanceId;
        })
        .filter(Boolean);
}

function getSelectedCardName() {
    if (dom.cardNameSelect) {
        return dom.cardNameSelect.value;
    }
    return '';
}

function forceRender() {
    render(GameState.getState());
}

const UIRenderer = Object.freeze({
    init: init,
    render: render,
    renderCard: renderCard,
    renderCardBack: renderCardBack,
    forceRender: forceRender,
    getDefusePosition: getDefusePosition,
    getOpponents: getOpponents,
    setViewerPlayerId: setViewerPlayerId,
    toggleLogDrawer: toggleLogDrawer,
    getSelectedComboCards: getSelectedComboCards,
    getSelectedCardName: getSelectedCardName,
    playEffect: playEffect
});

export {UIRenderer, getOpponents};
export {effectScale, effectStyle} from './effects.js';
export {getLogToggleState} from './log.js';
export {playerAvatarIndex} from './avatars.js';
export {sortHandForDisplay} from './cards.js';
