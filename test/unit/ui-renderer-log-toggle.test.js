import {describe, it, expect} from 'vitest';
import {getLogToggleState} from '../../js/modules/10-ui-renderer.js';

// Issue #157 — the log-drawer toggle must communicate its on/off state.
// These tests pin the pure state → label/class/aria mapping that
// setLogDrawer() applies to the DOM.
describe('Module 10 — Log drawer toggle state mapping', () => {
    it('shows the closed label and no active class while the drawer is closed', () => {
        const state = getLogToggleState(false);

        expect(state.label).toBe('Log ▸');
        expect(state.active).toBe(false);
        expect(state.ariaExpanded).toBe('false');
        expect(state.ariaPressed).toBe('false');
    });

    it('shows the open label and the active class while the drawer is open', () => {
        const state = getLogToggleState(true);

        expect(state.label).toBe('Log ✕');
        expect(state.active).toBe(true);
        expect(state.ariaExpanded).toBe('true');
        expect(state.ariaPressed).toBe('true');
    });

    it('labels the open and closed states differently', () => {
        expect(getLogToggleState(true).label).not.toBe(getLogToggleState(false).label);
    });

    it('treats any truthy value as open and a missing value as closed', () => {
        expect(getLogToggleState(1).active).toBe(true);
        expect(getLogToggleState(undefined).active).toBe(false);
        expect(getLogToggleState(null).label).toBe('Log ▸');
    });

    it('returns a fresh object per call so callers cannot corrupt shared state', () => {
        const first = getLogToggleState(true);
        first.label = 'mutated';
        expect(getLogToggleState(true).label).toBe('Log ✕');
    });
});
