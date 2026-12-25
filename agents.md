# Agents Guide — Exploding Kittens

> Quick-start for AI coding agents working on this repository.
> Read this first before making any changes.

---

## Task Workflow (issue-driven)

Every task in this repo is tracked as a **GitHub issue** — see the outer
`projects-main/agents.md` "Standard Ticket Workflow" for the full process.
In short:

- New task? **File it first**: `gh issue create --repo yongsin91/exploding_kittens …`
  — never start work that isn't an issue. Long-form tickets may also be
  committed under `plan/<wave>/issues/` linking the issue number.
- Solving? One ticket = one **fresh agent session**; the agent reads the full
  issue body itself (`scripts/ticket-view.sh exploding_kittens <num>` or
  `gh issue view <num> --repo yongsin91/exploding_kittens`), then follows the
  ticket's ground rules, TDD requirements, and verification steps.

---

## Project Overview

A browser-based card game where players draw cards and try to avoid the Exploding Kitten. Pure vanilla HTML/CSS/JS — no frameworks, no build tools, no runtime dependencies. Single-page app with 14 JavaScript modules loaded via `<script>` tags.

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

No other dependencies. The game itself runs entirely in the browser with zero install.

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

If all 152 tests pass, your environment is ready.

### Coder Profile (Hermes Agent)

If running inside the Hermes coder profile, Playwright browsers are pre-installed — skip step 3.
The `.bashrc` sets `PLAYWRIGHT_BROWSERS_PATH` to the profile's browser cache.

**E2E suite takes ~5 minutes (152 tests).** The default 300s terminal timeout is too short.
Always use `timeout=600` or `background=true` when running tests:

```bash
npx playwright test --reporter=line 2>&1 | tail -5
```

### Manual Testing (No Server Needed)

The game is a static single-page app. Just open `index.html` directly in a browser:

```bash
# Option A: open directly
open index.html          # macOS
xdg-open index.html      # Linux
start index.html         # Windows (WSL)

# Option B: serve locally (optional, avoids file:// quirks)
npx serve .
# or
python3 -m http.server 8000
# then visit http://localhost:8000
```

### Debug Mode

Set `GAME_CONFIG.DEBUG = true` in `js/modules/01-constants.js` to enable `window.debug()` logging throughout the codebase. `console.error` and `console.warn` always output regardless.

---

## Project Structure

```
exploding_kittens/
├── index.html              # Single-page app — all screens & modals
├── styles/
│   └── main.css            # Dark theme, responsive layout, animations
├── js/
│   ├── app.js              # Setup screen controller, navigation
│   └── modules/            # 14 IIFE modules (see loading order below)
│       ├── 01-constants.js     # Card definitions, deck composition, config
│       ├── 02-deck.js          # Fisher-Yates shuffle, deck creation
│       ├── 03-game-state.js    # Single source of truth (observer pattern)
│       ├── 04-player.js        # Player lifecycle, hand management
│       ├── 05-turn-engine.js   # Turn start/end, card drawing, attacks
│       ├── 06-card-effects.js  # Card effect resolution
│       ├── 07-combo.js         # Combo detection & resolution
│       ├── 08-nope.js          # Nope counter-play, stacking
│       ├── 09-ai.js            # AI decision-making (3 difficulty levels)
│       ├── 10-ui-renderer.js   # DOM rendering (sole DOM touchpoint for game)
│       ├── 11-hotseat.js       # Pass-the-device multiplayer
│       ├── 12-events.js        # User input handlers
│       ├── 13-flow.js          # Game lifecycle — init, turns, win, restart
│       └── 14-ai-controller.js # AI turn execution
├── e2e/                    # Playwright E2E tests (152 tests, 11 spec files)
│   ├── helpers.js          # Shared test utilities
│   └── *.spec.js           # Test specs (00-smoke through 10-corrected-mechanics)
├── test/                   # Node.js unit tests
├── plan/                   # Architecture reviews, implementation plans, progress
├── task-completion/        # Task completion reports
├── playwright.config.js    # Playwright config (Chromium, headless, 30s timeout)
└── package.json            # Scripts: test:unit, test:e2e, test:e2e:headed
```

**Stats:** ~7,350 lines of source + ~3,600 lines of E2E tests. 152 tests.

---

## Module Loading Order

Modules load via `<script>` tags in `index.html` in strict dependency order. **Do not reorder script tags** without verifying dependencies:

```
01-constants → 02-deck → 03-game-state → 04-player → 05-turn-engine →
06-card-effects → 07-combo → 08-nope → 09-ai → 10-ui-renderer →
11-hotseat → 12-events → 13-flow → 14-ai-controller → app.js
```

Each module is an IIFE that attaches a frozen API to `window`:

```javascript
window.ModuleName = Object.freeze({methodA, methodB});
```

---

## Testing

### Commands

| Command                   | Purpose                                             |
| ------------------------- | --------------------------------------------------- |
| `npm run test:unit`       | Node.js unit tests (`test/run-test.js`)             |
| `npm run test:e2e`        | Playwright E2E suite (152 tests, headless Chromium) |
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

- Shared helpers live in `e2e/helpers.js` — use `gotoGame()`, `startGame()`, `waitForHumanTurn()`, `setupControlledGame()`, etc.
- For controlled state setup, use `page.evaluate()` to call `window.GameState.mutate()` directly — don't rely on random deck order.
- Use polling loops for timing-dependent assertions (nope resolution, AI turns).

---

## Coding Conventions

- **Module pattern** — IIFE with `Object.freeze()` on the public API
- **Variables** — `const` for constants, `let` for mutables. **No `var`.**
- **Naming** — `camelCase` for functions/variables, `UPPER_SNAKE_CASE` for constants
- **State access** — `mutate(fn)` for modifications, `getState()` for reads. Never `setState` with values read from `getState` for the same field — use `mutate` instead.
- **DOM manipulation** — Only in `10-ui-renderer.js` (game screen) and `app.js` (setup screen). No other module touches the DOM.
- **Modals** — State-driven via `activeModal` field. Only `renderModals()` touches modal CSS classes.
- **Error handling** — `console.error` for errors, `console.warn` for warnings, `window.debug()` for info logging

---

## Key Architecture Decisions

1. **Single source of truth** — All game state lives in `03-game-state.js` via the observer pattern. UI re-renders on state changes through subscriptions.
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

| Task                | How                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Add a new card type | Define in `01-constants.js` → add handler in `06-card-effects.js` → add UI in `10-ui-renderer.js` → write E2E test |
| Fix a game mechanic | Identify module → fix → run `npm run test:e2e` → verify all 152 tests pass                                         |
| Add a new test      | Create `e2e/NN-name.spec.js` → use helpers from `e2e/helpers.js` → run `npm run test:e2e`                          |
| Change UI/styling   | Edit `styles/main.css` and/or `10-ui-renderer.js` only                                                             |
| Debug AI behavior   | Enable `GAME_CONFIG.DEBUG = true` → check `window.AI.getPeekMemory()` in console                                   |

---

## Before You Commit

- [ ] `npm run test:e2e` passes (all 152 tests)
- [ ] `npm run test:unit` passes
- [ ] No `var` introduced — only `const`/`let`
- [ ] No DOM manipulation outside `10-ui-renderer.js` and `app.js`
- [ ] Module APIs remain frozen (`Object.freeze()`)
- [ ] Script tag order in `index.html` unchanged (or verified)
