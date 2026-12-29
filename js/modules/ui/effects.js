// Pixel-effect placement and scale helpers.

import {debug} from '@ek/game-core';
import ASSETS from '../00-assets.js';

export function effectScale(available, frameWidth = 80) {
    if (!Number.isFinite(available) || available <= 0 || frameWidth <= 0) return 1;
    return Math.max(1, Math.floor(available / frameWidth));
}

export function effectStyle(name, scale = 1) {
    const effect = ASSETS.effects[name];
    if (!effect) return null;

    const safeScale = Math.max(1, Math.floor(scale) || 1);
    const frameWidth = effect.frameWidth * safeScale;
    const frameHeight = effect.frameHeight * safeScale;
    const sheetWidth = effect.frames * frameWidth;

    return {
        className: `effect effect--${name}`,
        style: {
            '--effect-frame-w': `${frameWidth}px`,
            '--effect-w': `${frameWidth}px`,
            '--effect-h': `${frameHeight}px`,
            '--effect-scale': String(safeScale),
            'background-image': `url(${effect.src})`,
            'background-size': `${sheetWidth}px ${frameHeight}px`,
            'animation-name': `effect-play-${effect.frames}`,
            'animation-timing-function': `steps(${effect.frames})`,
            'animation-duration': `${effect.duration}ms`,
            'animation-iteration-count': '1',
            'animation-fill-mode': 'forwards'
        }
    };
}

function resolveEffectAnchor(container, anchor, effect) {
    if (anchor && typeof anchor.getBoundingClientRect === 'function') {
        const containerRect = container.getBoundingClientRect();
        const rect = anchor.getBoundingClientRect();

        return {
            x: rect.left - containerRect.left + container.scrollLeft + rect.width / 2,
            y: rect.top - containerRect.top + container.scrollTop + rect.height / 2,
            available: rect.width
        };
    }

    if (anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y)) {
        return {x: anchor.x, y: anchor.y, available: effect.frameWidth};
    }

    return null;
}

export function playEffect(name, anchor) {
    const effect = ASSETS.effects[name];
    if (!effect) {
        debug(`[Module 10] Unknown effect: ${name}`);
        return null;
    }

    const container = document.querySelector('.game-board');
    if (!container) {
        debug('[Module 10] No game board to play effect in');
        return null;
    }

    const point = resolveEffectAnchor(container, anchor, effect);
    if (!point) return null;

    const scale = effectScale(point.available, effect.frameWidth);
    const {className, style} = effectStyle(name, scale);
    const element = document.createElement('div');
    element.className = className;
    Object.keys(style).forEach((property) => {
        element.style.setProperty(property, style[property]);
    });

    const width = effect.frameWidth * scale;
    const height = effect.frameHeight * scale;
    element.style.left = `${Math.round(point.x - width / 2)}px`;
    element.style.top = `${Math.round(point.y - height / 2)}px`;

    element.addEventListener('animationend', () => element.remove(), {once: true});
    setTimeout(() => element.remove(), effect.duration + 100);
    container.appendChild(element);
    debug(`[Module 10] Playing effect ${name} at scale ${scale}`);

    return element;
}
