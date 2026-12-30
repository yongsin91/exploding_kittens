// Shared renderer context: cached DOM handles, viewer identity and memo keys.

export let dom = {};

export const uiRenderState = {
    lastDiscardTopInstanceId: null,
    lastHandKey: '',
    lastHandPlayerIndex: -1,
    lastHandInstanceIds: new Set(),
    lastOpponentSignature: '',
    pendingVictimSteal: null,
    lastVictimStealCardId: null,
    gameOverSoundPlayed: false,
    soundToggleBound: false
};

export function cacheDOM() {
    dom = {
        setupScreen: document.getElementById('setup-screen'),
        gameScreen: document.getElementById('game-screen'),
        gameOverScreen: document.getElementById('game-over-screen'),

        deckCount: document.getElementById('deck-count'),
        currentPlayerName: document.getElementById('current-player-name'),
        attackTurnCounter: document.getElementById('attack-turn-counter'),
        discardPile: document.getElementById('discard-pile'),
        discardLabel: document.getElementById('discard-label'),

        opponentsArea: document.getElementById('opponents-area'),
        actionLog: document.getElementById('action-log'),
        logToggle: document.getElementById('log-toggle'),
        soundToggle: document.getElementById('sound-toggle'),
        gameHeader: document.querySelector('.game-header'),

        playerHand: document.getElementById('player-hand'),
        drawBtn: document.getElementById('draw-btn'),
        endTurnBtn: document.getElementById('end-turn-btn'),
        comboHint: document.getElementById('combo-hint'),

        winnerText: document.getElementById('winner-text'),
        statsContainer: document.getElementById('stats-container'),

        peekModal: document.getElementById('peek-modal'),
        peekCards: document.getElementById('peek-cards'),
        defuseModal: document.getElementById('defuse-modal'),
        defuseDeckPicker: document.getElementById('defuse-deck-picker'),
        defuseConfirmBtn: document.getElementById('defuse-confirm-btn'),
        favorTargetModal: document.getElementById('favor-target-modal'),
        favorTargetList: document.getElementById('favor-target-list'),
        favorGiveModal: document.getElementById('favor-give-modal'),
        favorGiveCards: document.getElementById('favor-give-cards'),
        comboModal: document.getElementById('combo-modal'),
        comboList: document.getElementById('combo-list'),
        comboCardSelector: document.getElementById('combo-card-selector'),
        comboConfirmBtn: document.getElementById('combo-confirm-btn'),
        nopeModal: document.getElementById('nope-modal'),
        nopeYesBtn: document.getElementById('nope-yes-btn'),
        nopeNoBtn: document.getElementById('nope-no-btn'),
        threeKindModal: document.getElementById('three-kind-modal'),
        cardNameSelect: document.getElementById('card-name-select'),
        threeKindConfirmBtn: document.getElementById('three-kind-confirm-btn'),
        discardBrowserModal: document.getElementById('discard-browser-modal'),
        discardCards: document.getElementById('discard-cards')
    };
}

// Viewer identity — online mode only. Local AI mode renders from the
// current player's perspective, so this stays null there. In online
// mode each client renders from ITS seat: my hand at the bottom, others as
// opponents, and the draw button enabled only on my turn.
export let viewerPlayerId = null;

export function setViewerPlayerId(id) {
    viewerPlayerId = Number.isInteger(id) ? id : null;
}

export function getViewerIndex(state) {
    return viewerPlayerId !== null ? viewerPlayerId : state.currentPlayerIndex;
}

export function getOpponents(state) {
    if (!state || !Array.isArray(state.players)) return [];

    const players = state.players;
    const hasAI = players.some(function (player) {
        return player.isAI;
    });

    if (hasAI) {
        return players.filter(function (player) {
            return player.isAI;
        });
    }

    return players.filter(function (player, index) {
        return index !== getViewerIndex(state);
    });
}
