# Ticket M3-B — Favor + cat combos online

**GitHub issue:** https://github.com/yongsin91/exploding_kittens/issues/233
**Milestone:** M3 of the online multiplayer plan (`../docs/exploding_kittens/online_multiplayer_20261222/plan.md`).
**Prerequisite:** M3-A is merged (online nope windows, e2e test intents, `youCanNope` view flag). Read `agents.md` (repo root), the outer-repo docs at `../docs/exploding_kittens/online_multiplayer_20261222/` (`TASKS.md`, `PROGRESS-M2.md`), the M3-A commit, and this ticket.

## Ground rules — identical to M3-A (see `plan/online-multiplayer/issues/m3a-online-nope-windows.md` §Ground rules)

Same environment (`LD_LIBRARY_PATH` export, 600s timeouts), same definition of done (unit green, your spec green, full e2e green, lint 0), no `packages/game-core` changes, same intent contract (index.js `intents` map + game.js handler + 15-online-client method + 12-events intercept), same redaction rules. Commit message: `M3-B: favor and combo intents online`.

## Current state after M3-A

- `packages/server/src/game.js` plays single cards through a server-side nope window (`NopeWindow.open`) when `result.requiresNopeResolution`; the resolver is `resolveEffectPost(result, card, playerId)`.
- `M2_UNSUPPORTED` still rejects `favor` + the five cat types with "arrives in M3-B" messages. Playing a `nope` card directly is allowed (parity).
- E2E test intents `e2e-give` / `e2e-clear-hand` / `e2e-stack-deck` exist (env-gated `EK_E2E=1`).
- Client `12-events.js` has stubs: `handleTargetSelect` and `handleComboSubmit` bail with "arrives in M3" debug logs in online mode; `handleCardClick` in online mode forwards every card straight to `OnlineClient.playCard(cardInstanceId)` — **this must change** (see below).

## Reference flows (read both sides before changing either — TASKS rule #6)

- Local orchestration: `js/modules/12-events.js` (`handleCardClick` → favor target / combo modal, `handleTargetSelect`, `handleFavorGive`, `handleComboSubmit`, `handleThreeKindName`, `handleDiscardPick`) and `js/modules/13-flow.js` (`handleEffectPost`).
- Core API: `packages/game-core/src/combo.js` (`detectCombo`, `resolveCombo`, `removeComboCards`, `pickFromDiscard`), `effects.js` (`resolveCardEffect('favor', playerId, targetId)` → `{effectType:'favor', requiresUI:true, requiresNopeResolution:true}`), `player.js`.
- Renderer modal contracts (`js/modules/10-ui-renderer.js`): `favor-target-modal` renders buttons from `modalData.playerId` + alive players; `favor-give-modal` shows the hand of `modalData.targetPlayerId` (the **giver**) and clicks call `Events.handleFavorGive(instanceId)`; `three-kind-modal` select → `UIRenderer.getSelectedCardName()` returns the card **type** string; `discard-browser-modal` clicks call `Events.handleDiscardPick(instanceId)`; `combo-modal` selection is purely client-local UI.

## Design (decided — implement as described)

### 1. Favor (`game.js`)

- `playCard(playerId, cardInstanceId, targetId)` — extend with optional `targetId` (index.js passes it through):
    - For `card.type === 'favor'`: if no `targetId`, auto-target when exactly one alive opponent exists, else reject `{error: 'Choose a target player.'}`. Validate: target exists, alive, not the actor.
    - Resolve target BEFORE `resolveCardEffect` so the action log names the real target.
    - The nope-window resolver for favor opens the give modal **addressed to the giver**:
        ```js
        GameState.setState({
            activeModal: 'favor-give-modal',
            modalData: {
                playerId: targetId /* addressee = giver, for view privacy */,
                targetPlayerId: targetId,
                requesterId: playerId
            }
        });
        ```
        (views.js strips it from everyone else — no change needed there, the `playerId` rule already covers it.)
- New intent `favor-give {cardInstanceId}` → `favorGive(playerId, cardInstanceId)`: modal must be `favor-give-modal` and addressed to `playerId`; card must be in that player's hand → `removeCardFromHand` + `addCardToHand(requesterId, card)`, close modal, log `FAVER_GIVEN` (copy wording from `12-events.handleFavorGive`). **The turn does not end** — the favor player keeps their turn (local parity).

### 2. Combos (`game.js`)

- New intent `combo-submit {cardInstanceIds}` → `comboSubmit(playerId, cardInstanceIds)`: validate active-turn/action-phase/no window/no modal; all cards in hand; `Combo.detectCombo` must match; `Combo.removeComboCards` (discards them); then open a nope window:
    ```js
    NopeWindow.open({
        type: 'combo', cardType: comboInfo.comboType, comboInfo, playerId, targetId: null,
        description: v.player.name + ' plays ' + <Two of a Kind|Three of a Kind|Five Different> + ' combo',
        resolver: () => resolveComboPost(comboInfo, playerId)
    });
    ```
- Module-level `let pendingCombo = null;` (single game per process — same convention as the core singletons). `resolveComboPost` mirrors `12-events.handleComboSubmit`'s resolvers:
    - `two_of_a_kind`: exactly one alive opponent → `Combo.resolveCombo(comboInfo, playerId, thatId, null)` immediately; otherwise open `favor-target-modal` with `modalData {playerId, comboInfo, comboStage: 'two-of-a-kind-target'}` and stash `pendingCombo = {comboInfo}`.
    - `three_of_a_kind`: exactly one alive opponent → open `three-kind-modal` with `modalData {comboInfo, playerId, targetId}` directly; otherwise `favor-target-modal` with `comboStage: 'three-kind-target'` + stash.
    - `five_different`: open `discard-browser-modal` with `modalData {comboInfo, playerId, discardPile: <snapshot>}` (local parity with `handleComboSubmit`).
- New intent `target-select {targetId}` → `targetSelect(playerId, targetId)`: modal must be `favor-target-modal` addressed to `playerId` with a `comboStage`; validate target (alive, not self). For `'three-kind-target'` → switch to `three-kind-modal` `{comboInfo, playerId, targetId}`. For two-of-a-kind → clear modal, `Combo.resolveCombo(...)`, clear `pendingCombo`.
- New intent `three-kind-name {namedType}` → `threeKindName(playerId, namedType)`: modal `three-kind-modal` addressed to player; `namedType` must be a key of `CARD_TYPES`; clear modal, `Combo.resolveCombo(comboInfo, playerId, targetId, namedType)`, clear `pendingCombo`.
- New intent `discard-pick {cardInstanceId}` → `discardPick(playerId, cardInstanceId)`: modal `discard-browser-modal` addressed to player; `Combo.pickFromDiscard(playerId, cardInstanceId)`; clear modal + `pendingCombo`.
- **Remove the `M2_UNSUPPORTED` map entirely.**
- `startGame`/`backToLobby`: reset `pendingCombo = null`.

### 3. Client (`12-events.js`, `15-online-client.js`)

- `15-online-client.js`: `playCard(cardInstanceId, targetId)` (include `targetId` in the payload when given); add `favorGive(cardInstanceId)`, `comboSubmit(cardInstanceIds)`, `targetSelect(targetId)`, `threeKindName(namedType)`, `discardPick(cardInstanceId)` — all via `sendIntent`.
- `12-events.js` online intercepts:
    - **`handleCardClick`**: replace the plain `OnlineClient.playCard(cardInstanceId)` forward with an online branch that mirrors the local branching using the mirror state (my own hand is real in my view):
        - cat card (`cornerIcon`) and I'm the current player: pair of same type OR ≥5 unique icons → open the local `combo-modal` (selection stays client-side, submit is intercepted); otherwise forward the single-card play.
        - `favor`: exactly one alive opponent → `OnlineClient.playCard(id, thatId)`; otherwise set local `activeModal: 'favor-target-modal'` with `modalData {playerId: <my id>, favorTarget: true, cardInstanceId: id}` (a purely local pre-pick; the next server push cannot arrive before an intent is sent).
        - everything else: forward as today.
    - **`handleTargetSelect`** online branch: `modalData.comboStage` present → `OnlineClient.targetSelect(targetId)`; else if `modalData.favorTarget && modalData.cardInstanceId` → `OnlineClient.playCard(modalData.cardInstanceId, targetId)`; clear the local modal either way.
    - **`handleFavorGive`** online branch at top: `OnlineClient.favorGive(cardInstanceId)`.
    - **`handleComboSubmit`** online branch: ≥2 selected → `OnlineClient.comboSubmit(selectedComboCards.slice())`, clear selection + local modal.
    - **`handleThreeKindName`** online branch: `OnlineClient.threeKindName(UIRenderer.getSelectedCardName())`, clear local modal.
    - **`handleDiscardPick`** online branch: `OnlineClient.discardPick(cardInstanceId)`.
- No renderer changes needed (all modals render from the mirror state; server-addressed modals arrive via views).

### 4. Tests — new `e2e/52-online-m3b.spec.js`

Same two-context + e2e-intents pattern as `51-online-m3.spec.js` (own port, `EK_E2E=1`). Clear hands and give exact cards so nobody but the intended player can nope (keeps windows instant when desired). Suggested tests:

1. **Favor, 2 players (auto-target)**: A gets `favor`, B gets one `skip`. A clicks the favor card → window resolves instantly (B has no nope) → B's client shows `favor-give-modal` with their own card; A must NOT have the modal. B clicks the card → A's hand gains it, B's hand empties, log shows the give, A still current player on both clients.
2. **Favor is nopeable**: same setup but give B a `nope` too; B nopes within the window → after resolution the favor is cancelled, no give modal, the favor card stays discarded, turn unchanged.
3. **Two of a Kind**: A gets two `tacocat`, B gets one `attack`. A clicks a tacocat → local combo modal → select both (`.card--selected`) → `#combo-confirm-btn` → instant resolution (auto-target) steals B's card: A's hand has the attack, B's hand empty, both clients agree.
4. **Three of a Kind**: A gets three `cattermelon`, B gets one `shuffle`. Combo modal → confirm → target auto (single opponent) → `three-kind-modal` on A only → pick `Shuffle` → A steals it; B never sees the naming modal.
5. **Five Different**: A gets one of each cat type, discard pile empty-ish → combo → `discard-browser-modal` on A → pick a known discard card (play something first or stack the deck) → card joins A's hand. (Play the five-diff with no other nope holders so the window resolves instantly.)
6. **Anti-cheat**: B tries `favor-give` when no modal is addressed to them → error event / no state change; B tries `combo-submit` with A's card ids → rejected.

## Exit criteria

- Unit green, `52-online-m3b.spec.js` green, full e2e suite green, lint 0 errors.
- `M2_UNSUPPORTED` gone; every card/combo playable online with hot-seat-equivalent semantics.
- Commit `M3-B: ...` on the `fix/issue-233-online-favor-combos` branch (NOT `main`). Write the outer-repo `report.md` via `scripts/ticket-report.sh`. Report files changed, test counts, deviations.
