# Agents Guide — Exploding Kittens

> Quick-start for AI coding agents working on this repository.
> Read this first before making any changes.

---

## Task Workflow (issue-driven)

Every task in this repo is tracked as a **GitHub issue** — see the outer
`projects-main/agents.md` "Standard Ticket Workflow" for the full process.
In short:

- New task? **File it first**: `gh issue create --repo yongsin91/exploding_kittens …`
  — never start work that isn't an issue. Long-form tickets live in the
  outer `projects-main` repo under `docs/exploding_kittens/`, linking the issue number.
- Solving? One ticket = one **fresh agent session**; the agent reads the full
  issue body itself (`scripts/ticket-view.sh exploding_kittens <num>` or
  `gh issue view <num> --repo yongsin91/exploding_kittens`), then follows the
  ticket's ground rules, TDD requirements, and verification steps.

---

## Project Overview

A browser-based card game where players draw cards and try to avoid the Exploding Kitten. Pure vanilla HTML/CSS/JS — no frameworks, no build tools. The browser client has zero runtime dependencies; the optional self-hosted multiplayer server depends only on `socket.io`. Single-page app with one ES module entry point (`js/app.js`) that imports 8 browser modules under `js/modules/` and the shared `@ek/game-core` package.

- **Live demo:** https://yongsin91.github.io/exploding_kittens/
- **Repo:** https://github.com/yongsin91/exploding_kittens
- **Language:** JavaScript (ES6+)
- **License:** ISC (educational project)

---

## Prerequisites

| Requirement | Version                                  | Notes                             |
| ----------- | ---------------------------------------- | --------------------------------- |
| Node.js     | 18+                                      | Required for Playwright E2E tests |
| npm         | 9+                                       | Comes with Node.js                |
| Browser     | Chrome/Edge 90+, Firefox 88+, Safari 14+ | For manual testing                |

No other dependencies. The browser client runs entirely in the browser with zero install; only the optional self-hosted server needs `socket.io` (installed automatically by `npm install`).

---

## Environment Setup

```bash
# 1. Clone the repository
git clone https://github.com/yongsin91/exploding_kittens.git
cd exploding_kittens

# 2. Install dev dependencies (Playwright only)
npm install

# 3. Install Playwright browsers
npx playwright install chromium

# 4. Verify the setup — run the E2E test suite
npm run test:e2e
```

If the E2E suite passes (417 tests), your environment is ready.

### Coder Profile (Hermes Agent)

If running inside the Hermes coder profile, Playwright browsers are pre-installed — skip step 3.
The `.bashrc` sets `PLAYWRIGHT_BROWSERS_PATH` to the profile's browser cache.

**E2E suite takes ~10–12 minutes (417 tests).** The default 300s terminal timeout is too short.
Always use `timeout=600` or `background=true` when running tests:

```bash
npx playwright test --reporter=line 2>&1 | tail -5
```

### Manual Testing (Local Server Required)

The game uses native ES modules, so opening `index.html` via `file://` is blocked by CORS in most browsers. Serve the directory over HTTP:

```bash
# Option A: Python 3
python3 -m http.server 8000

# Option B: Node
npx serve .
# then visit http://localhost:8000
```

### Debug Mode

Set `GAME_CONFIG.DEBUG = true` in `packages/game-core/src/constants.js` to enable `window.debug()` logging throughout the codebase. `console.error` and `console.warn` always output regardless.

---

## Project Structure

```
exploding_kittens/
├── index.html              # Single-page app — all screens & modals, import map + module entry point
├── styles/
│   └── main.css            # Dark theme, responsive layout, animations
├── js/
│   ├── app.js              # ES module entry point — setup screen, navigation, window compat layer
│   └── modules/            # 8 browser ES modules
│       ├── 00-assets.js        # Art/audio manifest
│       ├── 10-ui-renderer.js   # DOM rendering (sole DOM touchpoint for game)
│       ├── 12-events.js        # User input handlers
│       ├── 13-flow.js          # Game lifecycle — init, turns, win, restart
│       ├── 14-ai-controller.js # AI turn execution
│       ├── 15-online-client.js # Socket.IO client for online mode
│       ├── 16-sound.js         # Sound effects & music
│       └── core-bridge.js      # Wires @ek/game-core events to UI handlers
├── packages/
│   ├── game-core/src/      # Pure game logic shared by browser UI and server
│   │   ├── constants.js        # Card definitions, deck composition, config
│   │   ├── deck.js             # Fisher-Yates shuffle, deck creation
│   │   ├── state.js            # Single source of truth (observer pattern)
│   │   ├── player.js           # Player lifecycle, hand management
│   │   ├── turn-engine.js      # Turn start/end, card drawing, attacks
│   │   ├── effects.js          # Card effect resolution
│   │   ├── combo.js            # Combo detection & resolution
│   │   ├── nope.js             # Nope counter-play, stacking
│   │   ├── ai.js               # AI decision-making (3 difficulty levels)
│   │   ├── events.js           # Core event bus
│   │   └── index.js            # Package entry point (@ek/game-core)
│   └── server/src/         # Self-hosted multiplayer server (socket.io)
├── test/                   # All tests
│   ├── unit/               # Vitest unit tests (33 files, 474 tests)
│   └── e2e/                # Playwright E2E tests (417 tests, 65 spec files)
│       └── helpers.js      # Shared test utilities
├── playwright.config.js    # Playwright config (Chromium, headless, 30s timeout)
└── package.json            # Scripts: test:unit, test:e2e, test:e2e:headed
```

**Stats:** ~9,200 lines of JavaScript source (`js/` + `packages/`) + ~2,500 lines of CSS; ~14,650 lines of E2E tests and ~5,400 lines of unit tests. 417 E2E + 474 unit tests.

---

## Module Loading

`index.html` declares an import map for the shared game-core package and loads the app through ES module scripts:

```html
<script type="importmap">
    {"imports": {"@ek/game-core": "./packages/game-core/src/index.js"}}
</script>
<script type="module" src="js/modules/16-sound.js"></script>
<script type="module" src="js/app.js"></script>
```

`js/app.js` imports the browser modules under `js/modules/` transitively; `16-sound.js` also has its own script tag so audio is initialized early. Browser modules use `import`/`export` and expose frozen APIs via `Object.freeze()`. `core-bridge.js` translates `@ek/game-core` events into UI calls, and `app.js` installs the `window.*` compatibility layer used by the E2E suite and the debug console.

---

## Testing

### Commands

| Command                   | Purpose                                             |
| ------------------------- | --------------------------------------------------- |
| `npm run test:unit`       | Vitest unit tests (`test/unit/**/*.test.js`)        |
| `npm run test:e2e`        | Playwright E2E suite (417 tests, headless Chromium) |
| `npm run test:e2e:headed` | Same suite, visible browser window                  |
| `npm run test:e2e:report` | Open last HTML test report                          |

### Test Configuration

- **Framework:** Playwright
- **Browser:** Chromium only (headless by default)
- **Timeout:** 30s per test, 10s per assertion
- **Parallelism:** Disabled (`workers: 1`, `fullyParallel: false`)
- **Screenshots:** Only on failure
- **Traces:** Retained on failure

### Writing Tests

- Shared helpers live in `test/e2e/helpers.js` — use `gotoGame()`, `startGame()`, `waitForHumanTurn()`, `setupControlledGame()`, etc.
- For controlled state setup, use `page.evaluate()` to call `window.GameState.mutate()` directly — don't rely on random deck order.
- Use polling loops for timing-dependent assertions (nope resolution, AI turns).

---

## Coding Conventions

- **Module pattern** — ES modules with `Object.freeze()` on the public API
- **Variables** — `const` for constants, `let` for mutables. **No `var`.**
- **Naming** — `camelCase` for functions/variables, `UPPER_SNAKE_CASE` for constants
- **State access** — `mutate(fn)` for modifications, `getState()` for reads. Never `setState` with values read from `getState` for the same field — use `mutate` instead.
- **DOM manipulation** — Only in `10-ui-renderer.js` (game screen) and `app.js` (setup screen). No other module touches the DOM.
- **Modals** — State-driven via `activeModal` field. Only `renderModals()` touches modal CSS classes.
- **Error handling** — `console.error` for errors, `console.warn` for warnings, `window.debug()` for info logging

### Comment conventions

- Comment only a non-obvious **why**; the code itself should carry the _what_.
- Never cite issue or PR numbers — provenance lives in git blame and PR descriptions.
- Keep design history out of comments; trim long essays to the constraint that still matters.
- Temporary workarounds and known limitations become backlog issues, not comments.

---

## Key Architecture Decisions

1. **Single source of truth** — All game state lives in `packages/game-core/src/state.js` via the observer pattern. UI re-renders on state changes through subscriptions.
2. **Frozen module APIs** — `Object.freeze()` prevents runtime modification of module interfaces.
3. **Draw pile convention** — `drawPile[drawPile.length - 1]` is the top of the deck. `pop()` draws from the top. `slice(-3).reverse()` gives the top 3 in draw order.
4. **Nope stacking** — Odd number of Nopes = cancelled, even = proceeds. Players cannot nope their own action or their own nope.
5. **No build step** — Everything runs directly in the browser. No bundler, no transpiler, no package manager at runtime.

---

## Debugging in the Browser

Open DevTools console on the game page:

```javascript
window.GameState.getState(); // Full state object
window.GameState.getStateSummary(); // Compact summary
window.Nope.getNopeSummary(); // Nope system state
window.TurnEngine.getTurnSummary(); // Turn state
window.AI.getPeekMemory(1); // AI player 1's peek memory
```

---

## Deployment

The game is deployed via GitHub Pages from the `main` branch. Pushing to `main` automatically updates the live site. No build step required — GitHub Pages serves the static files directly.

---

## Common Tasks for Agents

| Task                | How                                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add a new card type | Define in `packages/game-core/src/constants.js` → add handler in `packages/game-core/src/effects.js` → add UI in `js/modules/10-ui-renderer.js` → write E2E test |
| Fix a game mechanic | Identify module → fix → run `npm run test:e2e` → verify all 417 E2E tests pass                                                                                   |
| Add a new test      | Create `test/e2e/NN-name.spec.js` → use helpers from `test/e2e/helpers.js` → run `npm run test:e2e`                                                              |
| Change UI/styling   | Edit `styles/main.css` and/or `js/modules/10-ui-renderer.js` only                                                                                                |
| Debug AI behavior   | Enable `GAME_CONFIG.DEBUG = true` → check `window.AI.getPeekMemory()` in console                                                                                 |

---

## Before You Commit

- [ ] `npm run test:e2e` passes (all 417 E2E tests)
- [ ] `npm run test:unit` passes
- [ ] No `var` introduced — only `const`/`let`
- [ ] No DOM manipulation outside `10-ui-renderer.js` and `app.js`
- [ ] Module APIs remain frozen (`Object.freeze()`)
- [ ] Script tag order in `index.html` unchanged (or verified)
