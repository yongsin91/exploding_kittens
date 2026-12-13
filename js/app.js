/**
 * Exploding Kittens - Main Application Controller
 *
 * Manages:
 * - Setup screen interaction and validation
 * - Screen navigation and state management
 * - Form input handling
 * - Game initialization flow
 *
 * This is the entry point module, loaded via <script type="module"> in index.html.
 * It imports all game modules and sets up a window compatibility layer
 * for E2E testing and debug console access.
 *
 * @namespace GameApp
 */

'use strict';

import {
    CARD_TYPES,
    DECK_COMPOSITION,
    COMBO_TYPES,
    GAME_CONFIG,
    debug
} from './modules/01-constants.js';
import {Deck} from './modules/02-deck.js';
import {GameState} from './modules/03-game-state.js';
import {Player} from './modules/04-player.js';
import {TurnEngine} from './modules/05-turn-engine.js';
import {CardEffects} from './modules/06-card-effects.js';
import {Combo} from './modules/07-combo.js';
import {Nope} from './modules/08-nope.js';
import {AI} from './modules/09-ai.js';
import {UIRenderer} from './modules/10-ui-renderer.js';
import {HotSeat} from './modules/11-hotseat.js';
import {Events} from './modules/12-events.js';
import {GameFlow} from './modules/13-flow.js';
import {AIController} from './modules/14-ai-controller.js';

// ========== CONFIGURATION ==========
// MIN_PLAYERS and MAX_PLAYERS come from GAME_CONFIG (Module 1)
const DEFAULT_PLAYER_COUNT = 2;
const DEFAULT_GAME_MODE = 'ai';
const DEFAULT_AI_DIFFICULTY = 'medium';
const STORAGE_KEY = 'explodingKittens_settings';

// ========== SETUP STATE ==========

const setupState = {
    playerCount: DEFAULT_PLAYER_COUNT,
    gameMode: DEFAULT_GAME_MODE,
    aiDifficulty: DEFAULT_AI_DIFFICULTY,
    playerNames: []
};

// ========== DOM ELEMENT CACHE ==========

const DOM = {
    // Screens
    setupScreen: document.getElementById('setup-screen'),
    gameScreen: document.getElementById('game-screen'),
    gameOverScreen: document.getElementById('game-over-screen'),

    // Setup Form Elements
    setupForm: document.getElementById('setup-form'),
    playerCountSlider: document.getElementById('player-count-slider'),
    playerCountDisplay: document.getElementById('player-count-display'),
    difficultyGroup: document.getElementById('difficulty-group'),
    playerNamesContainer: document.getElementById('player-names-container'),
    aiDifficultySelect: document.getElementById('ai-difficulty'),
    startBtn: document.getElementById('start-btn'),
    resetDefaultsBtn: document.getElementById('reset-defaults-btn'),

    // Mode Toggle Buttons
    modeToggles: document.querySelectorAll('[data-mode]'),

    // Game Screen Elements
    gameContainer: document.querySelector('.game-container'),
    playAgainBtn: document.getElementById('play-again-btn'),

    // Modals
    modals: document.querySelectorAll('.modal'),
    modalCloseButtons: document.querySelectorAll('[data-modal-close]'),
    modalOverlays: document.querySelectorAll('.modal-overlay')
};

// ========== UTILITY FUNCTIONS ==========

/**
 * Log messages with namespace prefix
 * @param {string} message - Message to log
 * @param {string} [level='info'] - Log level (info, warn, error)
 */
function log(message, level = 'info') {
    const prefix = '[GameApp]';
    // Always log errors and warnings; gate info/debug behind DEBUG flag
    if (level === 'error' || level === 'warn' || (GAME_CONFIG && GAME_CONFIG.DEBUG)) {
        console[level](`${prefix} ${message}`);
    }
}

/**
 * Validate setup state
 * @returns {object} Validation result { valid: boolean, errors: string[] }
 */
function validateSetup() {
    const errors = [];

    if (
        setupState.playerCount < GAME_CONFIG.MIN_PLAYERS ||
        setupState.playerCount > GAME_CONFIG.MAX_PLAYERS
    ) {
        errors.push(
            `Player count must be between ${GAME_CONFIG.MIN_PLAYERS} and ${GAME_CONFIG.MAX_PLAYERS}`
        );
    }

    if (!setupState.gameMode) {
        errors.push('Game mode must be selected');
    }

    if (setupState.playerNames.length !== setupState.playerCount) {
        errors.push('All players must have names');
    }

    return {
        valid: errors.length === 0,
        errors
    };
}

/**
 * Update setup state with new values
 * @param {object} updates - Partial updates to apply
 */
function updateSetupState(updates) {
    setupState.playerCount = updates.playerCount ?? setupState.playerCount;
    setupState.gameMode = updates.gameMode ?? setupState.gameMode;
    setupState.aiDifficulty = updates.aiDifficulty ?? setupState.aiDifficulty;
    setupState.playerNames = updates.playerNames ?? setupState.playerNames;
}

/**
 * Get default player name based on index and game mode
 * @param {number} index - Player index (0-based)
 * @returns {string} Default player name
 */
function getDefaultPlayerName(index) {
    const isAI = setupState.gameMode === 'ai' && index > 0;
    return isAI ? `AI-${index}` : `Player ${index + 1}`;
}

// ========== SETTINGS PERSISTENCE ==========

/**
 * Save current setup state to localStorage.
 * Called on form submit so the last-used configuration persists.
 */
function saveSettings() {
    try {
        const settings = {
            playerCount: setupState.playerCount,
            gameMode: setupState.gameMode,
            aiDifficulty: setupState.aiDifficulty,
            playerNames: setupState.playerNames
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        log('Settings saved to localStorage');
    } catch (error) {
        log(`Failed to save settings: ${error.message}`, 'warn');
    }
}

/**
 * Restore setup state from localStorage.
 * Updates both setupState and DOM elements to match saved values.
 * @returns {boolean} True if settings were restored, false otherwise
 */
function restoreSettings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return false;

        const saved = JSON.parse(raw);

        // Validate player count
        const playerCount = parseInt(saved.playerCount, 10);
        if (
            isNaN(playerCount) ||
            playerCount < GAME_CONFIG.MIN_PLAYERS ||
            playerCount > GAME_CONFIG.MAX_PLAYERS
        ) {
            return false;
        }

        // Validate game mode
        const validModes = ['ai', 'hotseat'];
        const gameMode = validModes.includes(saved.gameMode) ? saved.gameMode : DEFAULT_GAME_MODE;

        // Validate AI difficulty
        const validDifficulties = ['easy', 'medium', 'hard'];
        const aiDifficulty = validDifficulties.includes(saved.aiDifficulty)
            ? saved.aiDifficulty
            : DEFAULT_AI_DIFFICULTY;

        // Validate player names
        const playerNames = Array.isArray(saved.playerNames) ? saved.playerNames : [];

        // Apply to state
        updateSetupState({playerCount, gameMode, aiDifficulty, playerNames});

        // Sync DOM elements
        DOM.playerCountSlider.value = String(playerCount);
        DOM.playerCountDisplay.textContent = String(playerCount);
        DOM.aiDifficultySelect.value = aiDifficulty;

        // Refresh dependent UI
        updateModeToggleUI();
        updateDifficultyVisibility();

        log('Settings restored from localStorage');
        return true;
    } catch (error) {
        log(`Failed to restore settings: ${error.message}`, 'warn');
        return false;
    }
}

/**
 * Clear saved settings from localStorage and reset to defaults.
 * Bound to the "Reset to Defaults" button on the setup screen.
 */
function handleResetDefaults() {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
        log(`Failed to clear settings: ${error.message}`, 'warn');
    }

    updateSetupState({
        playerCount: DEFAULT_PLAYER_COUNT,
        gameMode: DEFAULT_GAME_MODE,
        aiDifficulty: DEFAULT_AI_DIFFICULTY,
        playerNames: []
    });

    // Reset form elements
    DOM.playerCountSlider.value = String(DEFAULT_PLAYER_COUNT);
    DOM.playerCountDisplay.textContent = String(DEFAULT_PLAYER_COUNT);
    DOM.aiDifficultySelect.value = DEFAULT_AI_DIFFICULTY;

    // Update UI
    updateModeToggleUI();
    updateDifficultyVisibility();

    log('Settings reset to defaults');
}

// ========== SETUP SCREEN HANDLERS ==========

/**
 * Handle player count slider change
 * @param {Event} event - Change event from slider
 */
function handlePlayerCountChange(event) {
    const newCount = parseInt(event.target.value, 10);
    updateSetupState({playerCount: newCount});
    DOM.playerCountDisplay.textContent = newCount;
    updatePlayerNameInputs();
    log(`Player count changed to ${newCount}`);
}

/**
 * Handle game mode toggle button click
 * @param {Event} event - Click event from toggle button
 */
function handleModeToggle(event) {
    const mode = event.currentTarget.dataset.mode;
    updateSetupState({gameMode: mode});
    updateModeToggleUI();
    updateDifficultyVisibility();
    log(`Game mode changed to ${mode}`);
}

/**
 * Handle AI difficulty selection change
 * @param {Event} event - Change event from select
 */
function handleDifficultyChange(event) {
    updateSetupState({aiDifficulty: event.target.value});
    log(`AI difficulty changed to ${event.target.value}`);
}

/**
 * Handle form submission
 * @param {Event} event - Submit event from form
 */
function handleFormSubmit(event) {
    event.preventDefault();

    // Gather and validate player names
    gatherPlayerNames();

    // Validate setup
    const validation = validateSetup();
    if (!validation.valid) {
        validation.errors.forEach((error) => log(error, 'warn'));
        return;
    }

    log(`Setup valid - Starting game with config:`, 'info');
    log(JSON.stringify(setupState), 'info');

    // Persist settings so they survive page reloads
    saveSettings();

    // Initialize game
    startGame();
}

// ========== PLAYER NAME MANAGEMENT ==========

/**
 * Generate and render player name input fields
 * Updates DOM based on current player count and game mode
 */
function updatePlayerNameInputs() {
    const container = DOM.playerNamesContainer;
    container.innerHTML = '';

    for (let i = 0; i < setupState.playerCount; i++) {
        const isAI = setupState.gameMode === 'ai' && i > 0;
        const defaultName = getDefaultPlayerName(i);
        const placeholder = isAI ? `AI Opponent ${i}` : `Player ${i + 1}`;

        // Create input group
        const group = document.createElement('div');
        group.className = 'player-input-group';

        // Create label
        const label = document.createElement('label');
        label.htmlFor = `player-name-${i}`;
        label.className = 'player-input-label';
        label.textContent = isAI ? 'AI' : `P${i + 1}:`;

        // Create input field
        const input = document.createElement('input');
        input.type = 'text';
        input.id = `player-name-${i}`;
        input.className = 'player-name-input';
        input.placeholder = placeholder;
        input.value = setupState.playerNames[i] || defaultName;
        input.setAttribute('data-player-index', i);
        input.setAttribute('aria-label', `Name for ${isAI ? 'AI' : 'Player'} ${i + 1}`);
        input.maxLength = 20;

        group.appendChild(label);
        group.appendChild(input);
        container.appendChild(group);
    }

    log(`Updated player name inputs for ${setupState.playerCount} players`);
}

/**
 * Gather player names from input fields
 * Auto-generates default names for empty fields
 */
function gatherPlayerNames() {
    setupState.playerNames = [];
    const inputs = DOM.playerNamesContainer.querySelectorAll('input');

    inputs.forEach((input, index) => {
        let name = input.value.trim();

        if (!name) {
            name = getDefaultPlayerName(index);
        }

        setupState.playerNames.push(name);
    });

    log(`Gathered player names: ${setupState.playerNames.join(', ')}`);
}

// ========== MODE & DIFFICULTY VISIBILITY ==========

/**
 * Update mode toggle UI based on current game mode
 * Updates visual state and aria-pressed attributes
 */
function updateModeToggleUI() {
    DOM.modeToggles.forEach((button) => {
        const isActive = button.dataset.mode === setupState.gameMode;
        button.classList.toggle('toggle-btn--active', isActive);
        button.setAttribute('aria-pressed', isActive);
    });

    updatePlayerNameInputs();
}

/**
 * Show/hide AI difficulty selector based on game mode
 */
function updateDifficultyVisibility() {
    const isAIMode = setupState.gameMode === 'ai';
    DOM.difficultyGroup.style.opacity = isAIMode ? '1' : '0.5';
    DOM.aiDifficultySelect.disabled = !isAIMode;

    const label = DOM.difficultyGroup.querySelector('.form-label');
    if (label) {
        label.style.color = isAIMode ? 'var(--color-text-light)' : 'var(--color-text-muted)';
    }
}

// ========== SCREEN NAVIGATION ==========

/**
 * Display a specific screen and hide others
 * @param {string} screenId - ID of screen to show
 */
function showScreen(screenId) {
    const screens = document.querySelectorAll('.screen');
    screens.forEach((screen) => {
        screen.classList.remove('screen--active');
    });

    const targetScreen = document.getElementById(screenId);
    if (targetScreen) {
        targetScreen.classList.add('screen--active');
        log(`Screen changed to: ${screenId}`);
    } else {
        log(`Screen not found: ${screenId}`, 'warn');
    }
}

// ========== MODAL MANAGEMENT ==========

/**
 * Modals that require a mandatory action and cannot be dismissed by the user
 * (backdrop click, Escape, or close button). The only way to close them is to
 * complete the required action (e.g. place the Exploding Kitten, give a card).
 */
const MANDATORY_MODALS = new Set(['defuse-modal', 'favor-give-modal']);

/**
 * Close a modal by updating game state.
 * The UIRenderer reacts to the state change and handles all DOM manipulation.
 * This is the single entry point for user-initiated modal closing.
 * Mandatory modals are ignored — they can only be closed by completing the
 * required action, never by backdrop click or Escape.
 * @param {string} modalId - ID of modal to close (used for combo cleanup)
 */
function closeModal(modalId) {
    // Mandatory modals cannot be dismissed — require completing the action
    if (MANDATORY_MODALS.has(modalId)) {
        debug('[GameApp] Cannot dismiss mandatory modal:', modalId);
        return;
    }
    // Clear combo selection when closing combo modal
    if (modalId === 'combo-modal' && Events && typeof Events.clearComboSelection === 'function') {
        Events.clearComboSelection();
    }
    // Update state — UIRenderer.renderModals() will handle DOM changes
    if (GameState) {
        GameState.setState({activeModal: null, modalData: {}});
    }
}

/**
 * Setup event listeners for all modal close buttons and overlays
 */
function setupModalListeners() {
    // Modal close buttons
    DOM.modalCloseButtons.forEach((button) => {
        button.addEventListener('click', (e) => {
            const modalId = e.currentTarget.dataset.modalClose;
            if (modalId) {
                closeModal(modalId);
            }
        });
    });

    // Modal overlay clicks (close on backdrop click)
    DOM.modalOverlays.forEach((overlay) => {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                const modal = overlay.closest('.modal');
                if (modal) {
                    closeModal(modal.id);
                }
            }
        });
    });

    log('Modal listeners registered');
}

// ========== GAME INITIALIZATION ==========

/**
 * Get setup state (read-only copy).
 * @returns {object} Deep copy of setup state
 */
function getSetupState() {
    return JSON.parse(JSON.stringify(setupState));
}

/**
 * Initialize and start the game
 * Transitions from setup screen to game screen
 */
function startGame() {
    try {
        log('Initializing game...');

        // Get setup configuration
        const config = getSetupState();

        // Initialize game via GameFlow controller
        if (GameFlow && typeof GameFlow.initGame === 'function') {
            GameFlow.initGame(config);
        } else {
            // Fallback: just show game screen
            showScreen('game-screen');
            log('GameFlow not available — showing game screen only', 'warn');
        }

        log('Game initialized successfully');
    } catch (error) {
        log(`Error starting game: ${error.message}`, 'error');
    }
}

// ========== RESET & RESTART ==========

/**
 * Reset setup screen to initial state
 */
function resetToSetupScreen() {
    // Restore saved settings if available, otherwise use defaults
    const restored = restoreSettings();
    if (!restored) {
        updateSetupState({
            playerCount: DEFAULT_PLAYER_COUNT,
            gameMode: DEFAULT_GAME_MODE,
            aiDifficulty: DEFAULT_AI_DIFFICULTY,
            playerNames: []
        });

        // Reset form elements
        DOM.playerCountSlider.value = String(DEFAULT_PLAYER_COUNT);
        DOM.playerCountDisplay.textContent = String(DEFAULT_PLAYER_COUNT);
        DOM.aiDifficultySelect.value = DEFAULT_AI_DIFFICULTY;

        // Update UI
        updateModeToggleUI();
        updateDifficultyVisibility();
    }

    // Show setup screen
    showScreen('setup-screen');

    log('Reset to setup screen');
}

// ========== EVENT LISTENER SETUP ==========

/**
 * Attach all event listeners to DOM elements
 */
function setupEventListeners() {
    // Player count slider
    DOM.playerCountSlider.addEventListener('change', handlePlayerCountChange);
    DOM.playerCountSlider.addEventListener('input', handlePlayerCountChange);

    // Mode toggle buttons
    DOM.modeToggles.forEach((button) => {
        button.addEventListener('click', handleModeToggle);
    });

    // AI difficulty selector
    DOM.aiDifficultySelect.addEventListener('change', handleDifficultyChange);

    // Form submission
    DOM.setupForm.addEventListener('submit', handleFormSubmit);

    // Reset to defaults button
    if (DOM.resetDefaultsBtn) {
        DOM.resetDefaultsBtn.addEventListener('click', handleResetDefaults);
    }

    // Play again button
    DOM.playAgainBtn.addEventListener('click', resetToSetupScreen);

    // Modal listeners
    setupModalListeners();

    log('Event listeners attached');
}

// ========== INITIALIZATION ==========

/**
 * Initialize the application
 * Called when DOM is ready
 */
function init() {
    try {
        log('Initializing application...');

        // Setup event listeners
        setupEventListeners();

        // Restore saved settings (updates DOM if found)
        const restored = restoreSettings();
        if (!restored) {
            // No saved settings — initialize with defaults
            updatePlayerNameInputs();
            updateDifficultyVisibility();
        }

        // Initialize game event handlers
        if (Events && typeof Events.init === 'function') {
            Events.init();
        }

        log('Application initialized successfully');
    } catch (error) {
        log(`Initialization error: ${error.message}`, 'error');
    }
}

// ========== PUBLIC API ==========

/**
 * Public API exposed via export.
 * Also attached to window for backward compatibility with E2E tests
 * and debug console access.
 */
const GameApp = {
    // Screen management
    showScreen,
    resetToSetupScreen,

    // Modal management
    closeModal,

    // State access (read-only)
    getSetupState,

    // Game control
    startGame,

    // Utility
    log
};

// ========== WINDOW COMPATIBILITY LAYER ==========
// Attach all modules to window for E2E test access and debug console.
// This is for testing/debugging only — production code should use ES imports.
// The E2E tests (e2e/*.spec.js) use page.evaluate(() => window.GameState.mutate(...))
// to interact with game state. Without this layer, those tests would break.

window.CARD_TYPES = CARD_TYPES;
window.DECK_COMPOSITION = DECK_COMPOSITION;
window.COMBO_TYPES = COMBO_TYPES;
window.GAME_CONFIG = GAME_CONFIG;
window.debug = debug;
window.Deck = Deck;
window.GameState = GameState;
window.Player = Player;
window.TurnEngine = TurnEngine;
window.CardEffects = CardEffects;
window.Combo = Combo;
window.Nope = Nope;
window.AI = AI;
window.UIRenderer = UIRenderer;
window.HotSeat = HotSeat;
window.Events = Events;
window.GameFlow = GameFlow;
window.AIController = AIController;
window.GameApp = GameApp;

// ========== DOM READY CHECK & START ==========

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

log('Module loaded successfully');

export {GameApp};
