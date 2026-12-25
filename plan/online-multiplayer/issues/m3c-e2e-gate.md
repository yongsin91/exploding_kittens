# Ticket M3-C — M3 E2E suite completion + quality gate

**GitHub issue:** https://github.com/yongsin91/exploding_kittens/issues/234
**Milestone:** M3 of the online multiplayer plan (`../docs/exploding_kittens/online_multiplayer_20261222/plan.md`).
**Prerequisite:** M3-A and M3-B are merged. Read `agents.md` (repo root) plus the outer-repo docs at `../docs/exploding_kittens/online_multiplayer_20261222/` (`TASKS.md`, `PROGRESS-M2.md`), the M3-A and M3-B commits, and this ticket.

## Ground rules — identical to M3-A (see `plan/online-multiplayer/issues/m3a-online-nope-windows.md` §Ground rules)

Environment (`LD_LIBRARY_PATH`, 600s timeouts), definition of done, no `packages/game-core` changes. Commit message: `M3-C: M3 e2e coverage (StF privacy, full online game) + gate`.

## Scope

M3-A wrote `e2e/51-online-m3.spec.js` (nope windows) and M3-B wrote `e2e/52-online-m3b.spec.js` (favor/combos). This ticket adds the remaining M3 exit-criteria coverage, then runs the full gate.

### 1. New tests — `e2e/51-online-m3.spec.js` (append) or a new `e2e/53-online-m3c.spec.js`

Use the established pattern: spawn the server with `EK_E2E=1` + e2e intents for deterministic deals, two browser contexts.

1. **See-the-Future privacy** (StF is playable since M2 — the core of this test is the redaction contract):
    - Clear both hands; give A `see_the_future`; stack the deck with three known types (e.g. `['attack', 'skip', 'shuffle']`) via `e2e-stack-deck` so the peek is verifiable.
    - A plays StF → A's mirror shows `peek-modal` with the three known types; **B's mirror must have `activeModal: null`, `modalData: {}`, and B's DOM must never contain the peeked card types** (assert the modal element is inactive AND the page source / state JSON does not leak the card types).
    - A dismisses the peek (`data-modal-close="peek-modal"` button routes to the `dismiss-peek` intent) → both clients show no modal.
2. **Full game to completion between two contexts (win on both)**:
    - Clear both hands, stack the deck with a single `exploding_kitten`. The current player draws → no Defuse in hand → they explode and lose; the other player wins.
    - Assert on BOTH clients: `gamePhase === 'game-over'`, the game-over screen (`#game-over-screen.screen--active`) is shown, the winner text names the survivor, and the loser's `isAlive` is false.
3. **Play Again / restart over the wire**:
    - From the game-over state, click `#play-again-btn`. Expected M3 behaviour: the server returns the room to the lobby phase and broadcasts `lobby`; each online client, on receiving `lobby` while a game was in progress, returns to the setup screen (via `OnlineClient.reset()` + `window.GameApp.resetToSetupScreen()` — **verify this wiring exists in `15-online-client.js`; if the lobby-after-gameover handling is missing, add it: the `socket.on('lobby')` handler must distinguish initial host/join views from a post-game lobby push**).
    - Assert both clients end on `#setup-screen.screen--active` and the socket is disconnected. If you implement a different restart UX (e.g. staying in the room), document it in the report.
4. **Draw pile redaction under load** (cheap addition): after a few plays, re-assert on both clients that every `drawPile` entry is an inert `hidden-*` dummy and opponent hands are redacted — guards against regressions from the new intents.

### 2. Full quality gate

1. `npm run test:unit` — expect 395+ green.
2. Full Playwright suite with the LD_LIBRARY_PATH export and a ≥600s timeout (`npx playwright test --reporter=line`). Expect 418 (M2 baseline) + all new M3 specs green. **If a pre-existing spec fails, investigate before touching it — the M2 baseline was 418/418; any regression is yours to fix or escalate.**
3. `npm run lint` — 0 errors.
4. Screenshot baselines: `25-screenshots.spec.js` must be untouched (you changed no resting UI).

### 3. Documentation

- Update `../docs/exploding_kittens/online_multiplayer_20261222/plan.md`: mark M3 ✅ COMPLETE with the commit hash (the docs live in the OUTER repo `projects-main`, which is separate from the `exploding_kittens` git repo — do not commit outer-repo files inside the exploding_kittens repo).
- Write `../docs/exploding_kittens/online_multiplayer_20261222/PROGRESS-M3.md` mirroring `PROGRESS-M2.md`: what was built (per sub-milestone), key design decisions, bugs found & fixed, verification counts, deviations from TASKS.md, known limitations left for M4/M5.
- Update the intent protocol header comment in `packages/server/src/index.js` if it drifted (it documents the contract).

## Exit criteria (M3 milestone gate)

- A full online game between two independent browser contexts matches hot-seat semantics: nope windows, favor, combos, defuse placement, StF privacy, win screen — all over the wire with redacted views.
- Unit + full e2e + lint green. Docs updated.
- Commit `M3-C: ...` on the `fix/issue-234-m3-e2e-gate` branch in the `exploding_kittens` repo (NOT `main`). Write the outer-repo `report.md` via `scripts/ticket-report.sh`. Report: files changed, final test counts (unit / e2e), deviations, anything left for M4.
