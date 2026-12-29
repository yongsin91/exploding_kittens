// Action-log drawer rendering and toggle state.

import {dom} from './context.js';

const LOG_TOGGLE_LABELS = Object.freeze({
    closed: 'Log ▸',
    open: 'Log ✕'
});

/**
 * Map the drawer's open state to everything the toggle button shows.
 * @param {boolean} open - Whether the log drawer is open
 * @returns {{label: string, active: boolean, ariaExpanded: string, ariaPressed: string}}
 */
export function getLogToggleState(open) {
    const isOpen = Boolean(open);
    return {
        label: isOpen ? LOG_TOGGLE_LABELS.open : LOG_TOGGLE_LABELS.closed,
        active: isOpen,
        ariaExpanded: String(isOpen),
        ariaPressed: String(isOpen)
    };
}

export function setLogDrawer(open) {
    if (!dom.actionLog || !dom.logToggle) return;

    const toggleState = getLogToggleState(open);

    dom.actionLog.classList.toggle('action-log--open', toggleState.active);
    // clip-path makes the header a stacking context, which would trap the
    // toggle's z-index below the open drawer (#163); drop the clip while open.
    if (dom.gameHeader) {
        dom.gameHeader.classList.toggle('game-header--drawer-open', toggleState.active);
    }
    dom.logToggle.classList.toggle('log-toggle--active', toggleState.active);
    dom.logToggle.setAttribute('aria-expanded', toggleState.ariaExpanded);
    dom.logToggle.setAttribute('aria-pressed', toggleState.ariaPressed);
    dom.logToggle.textContent = toggleState.label;
}

export function toggleLogDrawer() {
    if (!dom.actionLog) return;
    setLogDrawer(!dom.actionLog.classList.contains('action-log--open'));
}

export function renderLog(state) {
    if (!dom.actionLog) return;

    // Rebuilt with the log: a close button inside the drawer (#163), so the
    // log can be dismissed from within its own panel. DOM building stays here.
    dom.actionLog.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'log-drawer-header';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'log-close';
    closeBtn.className = 'log-close';
    closeBtn.setAttribute('aria-label', 'Close action log');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', function () {
        setLogDrawer(false);
    });

    header.appendChild(closeBtn);
    dom.actionLog.appendChild(header);

    const log = state.actionLog || [];
    const recentEntries = log.slice(-50);

    recentEntries.forEach(function (entry) {
        const logEl = document.createElement('div');
        logEl.className = 'log-entry';

        const time = entry.timestamp
            ? new Date(entry.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit'
              })
            : '';

        const playerLabel = entry.playerName ? '[' + entry.playerName + '] ' : '';

        logEl.textContent = time + ' ' + playerLabel + (entry.description || '');
        dom.actionLog.appendChild(logEl);
    });

    dom.actionLog.scrollTop = dom.actionLog.scrollHeight;
}
