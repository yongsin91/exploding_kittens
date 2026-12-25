// Setup screen controller — screen navigation and modal close (overview: TECHNICAL.md)

'use strict';

import {
    CARD_TYPES,
    DECK_COMPOSITION,
    COMBO_TYPES,
    GAME_CONFIG,
    debug,
    Deck,
    GameState,
    Player,
    TurnEngine,
    CardEffects,
    Combo,
    Nope,
    AI,
    CoreEvents
} from '@ek/game-core';
import './modules/core-bridge.js';
import {UIRenderer} from './modules/10-ui-renderer.js';
import {HotSeat} from './modules/11-hotseat.js';
import {Events} from './modules/12-events.js';
import {GameFlow} from './modules/13-flow.js';
import {AIController} from './modules/14-ai-controller.js';
import {OnlineClient} from './modules/15-online-client.js';
import {Sound} from './modules/16-sound.js';

const DEFAULT_PLAYER_COUNT = GAME_CONFIG.MIN_PLAYERS;
const DEFAULT_GAME_MODE = 'ai';
const DEFAULT_AI_DIFFICULTY = 'medium';
const STORAGE_KEY = 'explodingKittens_settings';

const setupState = {
    playerCount: DEFAULT_PLAYER_COUNT,
    gameMode: DEFAULT_GAME_MODE,
    aiDifficulty: DEFAULT_AI_DIFFICULTY,
    playerNames: []
};

const DOM = {
    setupScreen: document.getElementById('setup-screen'),
    gameScreen: document.getElementById('game-screen'),
    gameOverScreen: document.getElementById('game-over-screen'),

    setupForm: document.getElementById('setup-form'),
    playerCountSlider: document.getElementById('player-count-slider'),
    playerCountDisplay: document.getElementById('player-count-display'),
    difficultyGroup: document.getElementById('difficulty-group'),
    playerNamesContainer: document.getElementById('player-names-container'),
    aiDifficultySelect: document.getElementById('ai-difficulty'),
    startBtn: document.getElementById('start-btn'),
    resetDefaultsBtn: document.getElementById('reset-defaults-btn'),

    modeToggles: document.querySelectorAll('[data-mode]'),

    gameContainer: document.querySelector('.game-container'),
    playAgainBtn: document.getElementById('play-again-btn'),

    modals: document.querySelectorAll('.modal'),
    modalCloseButtons: document.querySelectorAll('[data-modal-close]'),
    modalOverlays: document.querySelectorAll('.modal-overlay')
};

function log(message, level = 'info') {
    const prefix = '[GameApp]';
    if (level === 'error' || level === 'warn' || (GAME_CONFIG && GAME_CONFIG.DEBUG)) {
        console[level](`${prefix} ${message}`);
    }
}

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

function updateSetupState(updates) {
    setupState.playerCount = updates.playerCount ?? setupState.playerCount;
    setupState.gameMode = updates.gameMode ?? setupState.gameMode;
    setupState.aiDifficulty = updates.aiDifficulty ?? setupState.aiDifficulty;
    setupState.playerNames = updates.playerNames ?? setupState.playerNames;
}

function getDefaultPlayerName(index) {
    const isAI = setupState.gameMode === 'ai' && index > 0;
    return isAI ? `AI-${index}` : `Player ${index + 1}`;
}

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

function restoreSettings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return false;

        const saved = JSON.parse(raw);

        const playerCount = parseInt(saved.playerCount, 10);
        if (
            isNaN(playerCount) ||
            playerCount < GAME_CONFIG.MIN_PLAYERS ||
            playerCount > GAME_CONFIG.MAX_PLAYERS
        ) {
            return false;
        }

        const validModes = ['ai', 'hotseat'];
        const gameMode = validModes.includes(saved.gameMode) ? saved.gameMode : DEFAULT_GAME_MODE;

        const validDifficulties = ['easy', 'medium', 'hard'];
        const aiDifficulty = validDifficulties.includes(saved.aiDifficulty)
            ? saved.aiDifficulty
            : DEFAULT_AI_DIFFICULTY;

        const playerNames = Array.isArray(saved.playerNames) ? saved.playerNames : [];

        updateSetupState({playerCount, gameMode, aiDifficulty, playerNames});

        DOM.playerCountSlider.value = String(playerCount);
        DOM.playerCountDisplay.textContent = String(playerCount);
        DOM.aiDifficultySelect.value = aiDifficulty;

        updateModeToggleUI();
        updateDifficultyVisibility();

        log('Settings restored from localStorage');
        return true;
    } catch (error) {
        log(`Failed to restore settings: ${error.message}`, 'warn');
        return false;
    }
}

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

    DOM.playerCountSlider.value = String(DEFAULT_PLAYER_COUNT);
    DOM.playerCountDisplay.textContent = String(DEFAULT_PLAYER_COUNT);
    DOM.aiDifficultySelect.value = DEFAULT_AI_DIFFICULTY;

    updateModeToggleUI();
    updateDifficultyVisibility();

    log('Settings reset to defaults');
}

function handlePlayerCountChange(event) {
    const newCount = parseInt(event.target.value, 10);
    updateSetupState({playerCount: newCount});
    DOM.playerCountDisplay.textContent = newCount;
    updatePlayerNameInputs();
    log(`Player count changed to ${newCount}`);
}

function handleModeToggle(event) {
    const mode = event.currentTarget.dataset.mode;
    updateSetupState({gameMode: mode});
    updateModeToggleUI();
    updateDifficultyVisibility();
    log(`Game mode changed to ${mode}`);
}

function handleDifficultyChange(event) {
    updateSetupState({aiDifficulty: event.target.value});
    log(`AI difficulty changed to ${event.target.value}`);
}

function handleFormSubmit(event) {
    event.preventDefault();

    // Online mode is driven by the lobby panel buttons, not the form.
    if (setupState.gameMode === 'online') {
        return;
    }

    gatherPlayerNames();

    const validation = validateSetup();
    if (!validation.valid) {
        validation.errors.forEach((error) => log(error, 'warn'));
        return;
    }

    log(`Setup valid - Starting game with config:`, 'info');
    log(JSON.stringify(setupState), 'info');

    saveSettings();

    startGame();
}

function updatePlayerNameInputs() {
    const container = DOM.playerNamesContainer;
    container.innerHTML = '';

    for (let i = 0; i < setupState.playerCount; i++) {
        const isAI = setupState.gameMode === 'ai' && i > 0;
        const defaultName = getDefaultPlayerName(i);
        const placeholder = isAI ? `AI Opponent ${i}` : `Player ${i + 1}`;

        const group = document.createElement('div');
        group.className = 'player-input-group';

        const label = document.createElement('label');
        label.htmlFor = `player-name-${i}`;
        label.className = 'player-input-label';
        label.textContent = isAI ? 'AI' : `P${i + 1}:`;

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

function updateModeToggleUI() {
    DOM.modeToggles.forEach((button) => {
        const isActive = button.dataset.mode === setupState.gameMode;
        button.classList.toggle('toggle-btn--active', isActive);
        button.setAttribute('aria-pressed', isActive);
    });

    updateOnlineVisibility();
    updatePlayerNameInputs();
}

// Online mode replaces the local-game controls with the server lobby panel.
function updateOnlineVisibility() {
    const isOnline = setupState.gameMode === 'online';

    const onlinePanel = document.getElementById('online-panel');
    const countGroup = DOM.playerCountSlider.closest('.form-group');
    const namesGroup = document.getElementById('player-names-group');

    [onlinePanel, countGroup, namesGroup, DOM.startBtn].forEach((el) => {
        if (!el) return;
        const isPanel = el === onlinePanel;
        el.classList.toggle('hidden', isPanel ? !isOnline : isOnline);
    });

    if (isOnline) {
        const status = document.getElementById('online-status');
        if (status && !status.textContent) {
            status.textContent = 'Host a game or join with a room code.';
            status.className = 'online-status';
        }
    }
}

function updateDifficultyVisibility() {
    const isAIMode = setupState.gameMode === 'ai';
    DOM.difficultyGroup.style.opacity = isAIMode ? '1' : '0.5';
    DOM.aiDifficultySelect.disabled = !isAIMode;

    const label = DOM.difficultyGroup.querySelector('.form-label');
    if (label) {
        label.style.color = isAIMode ? 'var(--color-text-light)' : 'var(--color-text-muted)';
    }
}

function showScreen(screenId) {
    const screens = document.querySelectorAll('.screen');
    screens.forEach((screen) => {
        screen.classList.remove('screen--active');
    });

    const targetScreen = document.getElementById(screenId);
    if (targetScreen) {
        targetScreen.classList.add('screen--active');
        // Issue #220: screens are normal-flow pages, so a switch must start at
        // the top instead of inheriting the previous screen's document scroll
        // offset (the #201 setup/game-over scroll-offset quirk).
        window.scrollTo({top: 0, left: 0, behavior: 'instant'});
        log(`Screen changed to: ${screenId}`);
    } else {
        log(`Screen not found: ${screenId}`, 'warn');
    }
}

const MANDATORY_MODALS = new Set(['defuse-modal', 'favor-give-modal']);

function closeModal(modalId) {
    if (MANDATORY_MODALS.has(modalId)) {
        debug('[GameApp] Cannot dismiss mandatory modal:', modalId);
        return;
    }
    if (modalId === 'combo-modal' && Events && typeof Events.clearComboSelection === 'function') {
        Events.clearComboSelection();
    }
    if (modalId === 'peek-modal' && OnlineClient.isActive()) {
        OnlineClient.dismissPeek();
        return;
    }
    if (GameState) {
        GameState.setState({activeModal: null, modalData: {}});
    }
}

function setupModalListeners() {
    DOM.modalCloseButtons.forEach((button) => {
        button.addEventListener('click', (e) => {
            const modalId = e.currentTarget.dataset.modalClose;
            if (modalId) {
                closeModal(modalId);
            }
        });
    });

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

function getSetupState() {
    return JSON.parse(JSON.stringify(setupState));
}

function startGame() {
    try {
        log('Initializing game...');

        const config = getSetupState();

        if (GameFlow && typeof GameFlow.initGame === 'function') {
            GameFlow.initGame(config);
        } else {
            showScreen('game-screen');
            log('GameFlow not available — showing game screen only', 'warn');
        }

        log('Game initialized successfully');
    } catch (error) {
        log(`Error starting game: ${error.message}`, 'error');
    }
}

function resetToSetupScreen() {
    OnlineClient.reset();
    const restored = restoreSettings();
    if (!restored) {
        updateSetupState({
            playerCount: DEFAULT_PLAYER_COUNT,
            gameMode: DEFAULT_GAME_MODE,
            aiDifficulty: DEFAULT_AI_DIFFICULTY,
            playerNames: []
        });

        DOM.playerCountSlider.value = String(DEFAULT_PLAYER_COUNT);
        DOM.playerCountDisplay.textContent = String(DEFAULT_PLAYER_COUNT);
        DOM.aiDifficultySelect.value = DEFAULT_AI_DIFFICULTY;

        updateModeToggleUI();
        updateDifficultyVisibility();
    }

    showScreen('setup-screen');

    log('Reset to setup screen');
}

function setupEventListeners() {
    DOM.playerCountSlider.addEventListener('change', handlePlayerCountChange);
    DOM.playerCountSlider.addEventListener('input', handlePlayerCountChange);

    DOM.modeToggles.forEach((button) => {
        button.addEventListener('click', handleModeToggle);
    });

    DOM.aiDifficultySelect.addEventListener('change', handleDifficultyChange);

    DOM.setupForm.addEventListener('submit', handleFormSubmit);

    if (DOM.resetDefaultsBtn) {
        DOM.resetDefaultsBtn.addEventListener('click', handleResetDefaults);
    }

    DOM.playAgainBtn.addEventListener('click', () => {
        // Online restart is server-driven: 12-events forwards a play-again
        // intent and the lobby broadcast performs the reset.
        if (OnlineClient.isActive()) return;
        resetToSetupScreen();
    });

    setupModalListeners();

    log('Event listeners attached');
}

function init() {
    try {
        log('Initializing application...');

        setupEventListeners();

        OnlineClient.initSetupBindings();

        if (Sound && typeof Sound.init === 'function') {
            Sound.init();
        }

        const restored = restoreSettings();
        if (!restored) {
            updatePlayerNameInputs();
            updateDifficultyVisibility();
        }

        if (Events && typeof Events.init === 'function') {
            Events.init();
        }

        log('Application initialized successfully');
    } catch (error) {
        log(`Initialization error: ${error.message}`, 'error');
    }
}

const GameApp = {
    showScreen,
    resetToSetupScreen,
    closeModal,
    getSetupState,
    startGame,
    log
};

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
window.OnlineClient = OnlineClient;
window.Events = Events;
window.GameFlow = GameFlow;
window.AIController = AIController;
window.Sound = Sound;
window.CoreEvents = CoreEvents;
window.GameApp = GameApp;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

log('Module loaded successfully');

export {GameApp};
