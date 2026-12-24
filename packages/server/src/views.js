// Player views — per-player redaction of the authoritative game state.
//
// The server holds the full state; clients only ever receive their own view.
// Hidden information (other players' hands, deck order) is replaced with
// inert placeholders so the existing UI renderer works unchanged — it only
// ever reads hand.length for opponents and deck length for the draw pile.
//
// Privacy rules (mirrors hot-seat privacy logic):
//   - each player sees only their own hand
//   - draw pile order never leaves the server (only its size, as dummies)
//   - modal data (defuse placement, See-the-Future peek) is delivered only
//     to the player it belongs to (modalData.playerId)

function hiddenCard(i) {
    return {instanceId: 'hidden-' + i, type: 'hidden', name: 'Hidden', emoji: ''};
}

function buildPlayerView(state, viewerPlayerId) {
    const view = JSON.parse(JSON.stringify(state));

    // Redact hands of other players (size preserved, contents inert).
    view.players.forEach((p) => {
        if (p.id !== viewerPlayerId) {
            p.hand = p.hand.map((c, i) => hiddenCard(i));
        }
    });

    // Redact the draw pile — order must never leave the server.
    view.drawPile = view.drawPile.map((c, i) => hiddenCard(i));

    // The discard pile is public (face up).

    // Modal privacy: only the addressee receives the data.
    const md = view.modalData || {};
    if (md.playerId !== undefined && md.playerId !== viewerPlayerId) {
        view.activeModal = null;
        view.modalData = {};
    }

    // M2 has no online nope windows — never expose stale window state.
    view.nopeWindowActive = false;
    view.nopeWindowCard = null;
    view.nopeWindowExpires = null;

    // Scrub instance ids of hidden cards from the log? The action log only
    // records names/types, not hand contents — safe as is.
    return view;
}

export {buildPlayerView};
