# Ticket M3-A — Online nope windows (server-authoritative)

**GitHub issue:** https://github.com/yongsin91/exploding_kittens/issues/232
**Milestone:** M3 of the online multiplayer plan. The plan docs (`plan.md`, `TASKS.md`, `PROGRESS-M2.md`) live in the OUTER `projects-main` repo at `../docs/exploding_kittens/online_multiplayer_20261222/` (outside this git repo).
**Read first:** `agents.md` (repo root), the outer `TASKS.md` (ground rules + M3 briefs), the outer `PROGRESS-M2.md` (what M2 built), this ticket.

## Ground rules (from TASKS.md — mandatory)

1. **Environment**: `export LD_LIBRARY_PATH=~/.local/pw-libs/usr/lib/x86_64-linux-gnu` before any e2e run. Full e2e suite ≈ 11 min — always run Playwright with a ≥600s timeout.
2. **Definition of done**: unit suite green (395+), your own new e2e spec green, full e2e suite green before finishing, `npm run lint` 0 errors.
3. **No commits/changes to `packages/game-core`** — it is shared by three game modes. All work is in `packages/server`, `js/modules/*`, `e2e/`.
4. **Intent contract**: adding an intent = handler in `intents` map in `packages/server/src/index.js` + function in `packages/server/src/game.js` + client method in `js/modules/15-online-client.js` + intercept in `js/modules/12-events.js`.
5. **View redaction** lives in `packages/server/src/views.js`. Modal privacy: `modalData.playerId !== viewer → strip`. New modals must carry `playerId` of their addressee.
6. **E2E deal randomness**: online tests cannot control the deck with M2 tooling — this ticket adds env-gated test intents (below) to fix that.
7. **Commit** your work on a `fix/issue-232-online-nope-windows` branch (create it from `main` first — **never commit directly to `main`**) with message `M3-A: server-authoritative online nope windows`. Then run `scripts/ticket-report.sh exploding_kittens 232 online-nope-windows` from the outer repo to write `report.md`. Do NOT push or open a PR — the orchestrator handles that.

## Current state (M2)

- `packages/server/src/game.js`: intent director. **`resolveEffectPost()` currently auto-resolves nopeable effects immediately** (comment says "M2: online nope windows arrive in M3"). `M2_UNSUPPORTED` map rejects favor/nope/cat cards.
- `packages/server/src/views.js`: zeroes `nopeWindowActive/Card/Expires` in every view; strips `modalData` when `modalData.playerId !== viewer`.
- `js/modules/12-events.js`: `handleNopeResponse()` has no online branch (local hot-seat/AI paths only).
- `e2e/50-online-m2.spec.js`: pattern to copy for spawning the server (`spawn('node', ['packages/server/src/index.js'], {env: {...process.env, PORT}})`, poll `fetch` until up).

## Design (decided — implement as described)

### 1. New `packages/server/src/nope-window.js`

The nope _rules_ (eligibility, stacking, odd/even resolution) already live in core `Nope` (`packages/game-core/src/nope.js`) — use it server-side, do NOT reimplement. What the core does NOT provide headless: the expiry timer is only armed when AI players exist (`openNopeWindow` → `startNopeWindowExpiry` runs only under the `hasAliveAIExpiry` branch; otherwise it just emits a `nope-window` CoreEvent). Online games have no AI (M4), so the server must arm its own deadline:

```js
// nope-window.js — deadline + countdown for online play
import {GAME_CONFIG, GameState, Nope} from '@ek/game-core';

let expiryTimeout = null;
let countdownInterval = null;
let deadline = 0;
let onChange = null; // set by index.js → broadcast views

export function setOnChange(fn) {
    onChange = fn;
}
export function isActive() {
    return Nope.isNopeWindowActive();
}

export function open(action) {
    const ok = Nope.openNopeWindow(action); // runs resolver synchronously if nobody is eligible
    if (ok && Nope.isNopeWindowActive()) armTimer();
    return ok;
}

function armTimer() {
    clearTimer();
    deadline = Date.now() + GAME_CONFIG.NOPE_WINDOW_DURATION_MS; // 5000ms
    countdownInterval = setInterval(() => {
        if (!Nope.isNopeWindowActive()) {
            clearTimer();
            return;
        }
        const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        GameState.mutate((state) => {
            if (state.modalData) state.modalData.nopeCountdown = remaining;
        });
        if (onChange) onChange();
    }, 500);
    expiryTimeout = setTimeout(() => {
        clearTimer();
        if (Nope.isNopeWindowActive()) Nope.forceCloseNopeWindow();
        if (onChange) onChange();
    }, GAME_CONFIG.NOPE_WINDOW_DURATION_MS);
}

export function clearTimer() {
    /* clear both timeout+interval, null them */
}
export function abort() {
    clearTimer();
} // called on reset/backToLobby — do NOT resolve
```

Key core facts (verified): `Nope.openNopeWindow(action)` requires `{playerId, resolver, description, ...}`; when zero players are eligible it calls `resolver()` synchronously and returns with no window. `Nope.playNope(playerId)` validates eligibility/ownership/stacking and mutates state. `Nope.handleNopeResponse(false, playerId)` declines; auto-closes the window only when no other eligible player remains. `Nope.forceCloseNopeWindow()` resolves (odd nopes → cancelled, even/zero → resolver runs). `TurnEngine` phases: window open sets `turnPhase: 'nope-window'`; close restores `'action'` — `validateActiveTurn` in game.js already rejects play/draw during the window. `GAME_CONFIG.NOPE_WINDOW_DURATION_MS === 5000`.

### 2. `game.js` changes

- Import `Nope` from core and `* as NopeWindow from './nope-window.js'`.
- `playCard()`: for effects with `result.requiresNopeResolution` (attack, skip, shuffle, see_the_future — check `packages/game-core/src/effects.js`), open the window instead of resolving immediately:
    ```js
    NopeWindow.open({
        type: 'play-card',
        cardType: card.type,
        playerId,
        targetId: null,
        description: v.player.name + ' plays ' + (card.name || card.type),
        resolver: () => resolveEffectPost(result, card, playerId)
    });
    ```
    Move the body of `resolveEffectPost` into the resolver (shuffle execute, StF peek modal, skip → `handleTurnEnd()`, attack → `activateAttack` + `handleTurnEnd()`). Non-nopeable results still resolve inline.
- Remove `nope` from `M2_UNSUPPORTED` and allow playing a Nope card directly as an action — this is local parity (client `handleCardClick` allows it; `resolveCardEffect('nope')` succeeds with `cancelsCard: true` and just logs). Keep favor + cat cards rejected for now (`'Favor arrives in M3-B.'` / `'Cat combos arrive in M3-B.'`) — M3-B removes the map.
- New `respondNope(playerId, wantNope)`:
    ```js
    if (!Nope.isNopeWindowActive()) return {error: 'No nope window open.'};
    if (wantNope) {
        if (!Nope.playNope(playerId)) return {error: 'You cannot Nope right now.'};
    } else Nope.handleNopeResponse(false, playerId);
    return null;
    ```
- New e2e helper intents (module functions in game.js; **only registered in index.js when `process.env.EK_E2E === '1'`** — the Playwright server spawn sets it; production never does):
    - `e2eGive(playerId, type)` — build a card `{instanceId: 'e2e-<type>-<n>' (unique counter), type, cornerIcon, emoji, name}` from `CARD_TYPES`, `Player.addCardToHand`.
    - `e2eClearHand(playerId)` — set that player's hand to `[]` via `GameState.mutate`.
    - `e2eStackDeck(types)` — push fresh e2e cards onto the **top** of the draw pile so `types[0]` is drawn first (drawPile's LAST element is the top / next drawn — push `cards.reverse()`).
      These give M3 tests a deterministic deal despite server-side shuffles. Also double-check them server-side (valid player id etc.).
- `startGame()` and `backToLobby()`: call `NopeWindow.abort()` and reset any module-level pending state.

### 3. `index.js` changes

- Import nope-window; after the intents map, add `'nope': (room, seat, {wantNope}) => Game.respondNope(seat.playerId, wantNope !== false)`.
- Register e2e intents only when `process.env.EK_E2E === '1'`: `'e2e-give' {playerId, type}`, `'e2e-clear-hand' {playerId}`, `'e2e-stack-deck' {types}`.
- Wire async broadcast: `NopeWindow.setOnChange(() => { ... find the room with phase 'active' or 'game-over' (single game per process), `broadcastState(room)`, and if `Game.gameOver() && room.phase === 'active'`set`room.phase = 'game-over'` and broadcast again ... })`. This covers timer-driven resolution (expiry, decline-auto-close) which mutates state outside an intent handler. Synchronous nope intents are covered by the existing post-intent `broadcastState`.

### 4. `views.js` changes

- Stop zeroing `nopeWindowActive/Card/Expires` — pass them through (public info; the played card is face-up, the deadline is broadcast).
- The nope modal is **public** (all players see it and the stack): its `modalData` has no top-level `playerId`, so the existing strip rule already leaves it intact — verify, don't break.
- Inject a per-viewer flag: when `view.activeModal === 'nope-modal'`, set `view.modalData.youCanNope = Nope.canPlayerNope(viewerPlayerId)` (import `Nope` from core). This lets each client show its own button state.

### 5. Client changes

- `js/modules/15-online-client.js`: add `respondNope(wantNope)` → `sendIntent('nope', {wantNope: !!wantNope})`.
- `js/modules/12-events.js` `handleNopeResponse()`: first branch — `if (OnlineClient.isActive()) { OnlineClient.respondNope(wantNope); return; }` (before the hot-seat branch; online mode never has hot-seat on).
- `js/modules/10-ui-renderer.js` `renderNopeModal()`: `const humanEligible = eligiblePlayers.some(p => p.isHuman)` becomes `const canNope = data.youCanNope !== undefined ? !!data.youCanNope : eligiblePlayers.some(p => p.isHuman);` and use `canNope` for the yes-button logic. Local/hot-seat behaviour unchanged (they have no `youCanNope`).

### 6. Tests — new `e2e/51-online-m3.spec.js`

Copy the server-spawn pattern from `e2e/50-online-m2.spec.js` (own port, e.g. 8099, `EK_E2E: '1'` in the spawn env). Use two browser contexts + the host/join/start helper. Use the e2e intents to make deals deterministic (clear hands, give exact cards, stack the deck). Tests to write:

1. **Nope cancels an attack**: clear both hands; give A `attack`, give B `nope`. Ensure A's turn (if B is first, `e2e-stack-deck ['skip']` and have B draw — never let a test draw an unknown card). A plays the attack → the nope modal appears on BOTH clients (assert `#nope-modal.modal--active` and the countdown element). B clicks `#nope-yes-btn` within the window → stack shows 1 nope (CANCELLED) on both. After the 5s expiry the action is cancelled: assert on both clients — action log contains "Action cancelled", `currentPlayerIndex` still A, `attackTurnsRemaining === 0`, B's hand no longer contains the nope.
2. **Window expiry lets the action proceed**: clear both; give A `skip`, give B `nope` (B eligible but will NOT click). A plays skip → modal on both; nobody nopes; after ~5–6s the window closes and the turn passes to B on BOTH clients. Assert countdown element was visible during the window.
3. **"Let it happen" (decline)**: same setup, but B clicks `#nope-no-btn` → window closes immediately, effect proceeds, turn passes to B.
4. **Out-of-window nope rejected**: after the window closes, a direct `'nope'` intent (via `page.evaluate` socket emit or a forced click) changes nothing / yields an error event.
5. **Direct nope-card play parity**: A (with no window open) plays a nope card as their action → accepted, card discarded, turn does not change.

Also keep the existing hot-seat nope spec green: `e2e/04-nope-mechanic.spec.js` must pass unchanged (it covers local mode — you touched no local nope logic).

## Exit criteria

- Unit green, `51-online-m3.spec.js` green, full e2e suite green, lint 0 errors.
- A two-browser nope interaction works end-to-end with server-authoritative timing.
- Commit `M3-A: ...` on the `fix/issue-232-online-nope-windows` branch (NOT `main`). Write the outer-repo `report.md` via `scripts/ticket-report.sh`. Report back: files changed, test counts, deviations from this ticket.
