# 🐱 Exploding Kittens

A browser-based card game where you draw cards and try to avoid the Exploding Kitten. Play solo against AI opponents or with friends on a self-hosted server.

## 🎮 Play the Game

👉 **[Play Exploding Kittens](https://yongsin91.github.io/exploding_kittens/)**

No download or installation needed. Works on desktop, tablet, and mobile browsers.

> **Unofficial fan project.** This is a non-commercial, educational implementation inspired by
> the Exploding Kittens card game. It is not affiliated with, endorsed by, or sponsored by
> Exploding Kittens, Inc. "Exploding Kittens" and related names are trademarks of their
> respective owners; all rights to the original game belong to its creators. Only the code in
> this repository is licensed, under the [ISC License](LICENSE).

## How to Play

You take turns drawing cards from the deck. If you draw an Exploding Kitten 💥 and don't have a Defuse 🔧, you're out. Last player standing wins.

Each turn you can either **draw a card** (ending your turn) or **play a card** from your hand to change the game:

| Card                  | What it does                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------- |
| 🔧 **Defuse**         | Saves you when you draw an Exploding Kitten — place it back in the deck wherever you want |
| ⚔️ **Attack**         | Skip your draw and force the next player to take 2 turns                                  |
| ⏭️ **Skip**           | End your turn without drawing                                                             |
| 🎁 **Favor**          | Steal a card from another player — they choose which one to give                          |
| 🔀 **Shuffle**        | Shuffles the draw pile                                                                    |
| 🔮 **See the Future** | Peek at the top 3 cards of the deck                                                       |
| 🚫 **Nope**           | Cancel another player's action — any card, any combo, anytime                             |

### Cat Card Combos

Cat cards have no effect on their own, but combine them for powerful plays:

- **Two of a Kind** (2 matching cats) — Steal a random card from any player
- **Three of a Kind** (3 matching cats) — Name a card type and steal it from a player
- **Five Different** (5 different cats) — Pick any card from the discard pile

All combos can be Noped by other players.

### Attack Stacking

If you're attacked and play an Attack card back, the next player takes your remaining turns **plus 2**. Chain attacks to pile the pressure on!

## Game Modes

### 🤖 AI Mode

Play against 1–4 computer opponents. Choose from three difficulty levels:

- **Easy** — Random card selection
- **Medium** — Strategic priorities (survival, disruption, card advantage)
- **Hard** — Card counting and advanced threat assessment

### 🌐 Online Mode (self-hosted)

Online multiplayer needs a game server, which the hosted GitHub Pages demo does not have — there, stick to AI mode. To play with friends over the network, run the server on your own machine and share the link: the server hosts the game page and the real-time connection on one port.

See **[SELF_HOSTING.md](SELF_HOSTING.md)** for the three-command Docker quickstart, the ngrok tunnel setup, and a Node.js-only alternative.

## Features

- **2–5 players** — AI opponents, or online multiplayer on a self-hosted server
- **3 AI difficulty levels** — From casual to challenging
- **Custom player names** — Or use auto-generated defaults
- **All 56 cards** — Full deck with every card type and combo
- **Nope counter-play** — Cancel any action, with stacking Nopes (odd = cancelled, even = proceeds)
- **See the Future** — Peek at upcoming cards and plan your moves
- **Defuse placement** — Choose exactly where to re-insert the Exploding Kitten
- **Discard pile browser** — Five Different combo lets you reclaim cards from the discard
- **Action log** — Every move is logged so you can follow what happened
- **Keyboard shortcuts** — `D` to draw, `S` to end turn, `Esc` to close modals
- **Responsive design** — Works on desktop, tablet, and mobile
- **Dark theme** — Easy on the eyes for long sessions
- **No install required** — The browser client is pure HTML/CSS/JS with zero runtime dependencies
- **ES modules** — Modern modular JavaScript (requires a local server — see below)

## Getting Started

The hosted build is the easiest way to play:

1. Go to **[the game page](https://yongsin91.github.io/exploding_kittens/)**
2. Choose how many players (2–5)
3. Pick AI Mode or Online
4. Enter player names
5. Click **Start Game**

That's it. No accounts, no downloads, no waiting.

### Running locally

The game uses **ES modules**, so opening `index.html` directly from disk
(via `file://`) will **not** work in most browsers — module scripts are blocked
by CORS on the `file://` protocol. Serve the directory over HTTP instead:

```bash
# Option A — Node (no install if you have npx)
npx serve .

# Option B — Python 3
python3 -m http.server 8000
```

Then open the printed URL (e.g. `http://localhost:8000`) in your browser.

## Visual regression tests

`npm test` is the single local command: it runs the Vitest unit tests first and then the full
Playwright E2E suite (the Playwright web server is started automatically).

```bash
npm ci
npx playwright install chromium
npm test
```

`test/e2e/25-screenshots.spec.js` locks the visuals in with Playwright `toHaveScreenshot` baselines:
every card type as an icon in the hand (desktop 1280×720 and phone 390×844), every card face at
1×, the card back / deck pile, the initial game screen at both viewports, and the table
background. Each PNG baseline lives in `test/e2e/25-screenshots.spec.js-snapshots/` and is committed;
a normal run compares the rendered page against it pixel-by-pixel and fails on any difference.

The captures are deterministic — `deviceScaleFactor: 1`, reduced-motion emulation, animations
disabled, the self-hosted pixel font loaded, and a fixed game state from `test/e2e/helpers.js` instead
of a random deal — so only real UI changes trip a comparison. Elements with timestamps (the action
log) are masked.

Run just the screenshot spec, or regenerate the baselines after an intentional UI change:

```bash
npx playwright test test/e2e/25-screenshots.spec.js
npx playwright test test/e2e/25-screenshots.spec.js --update-snapshots
```

Baselines are generated for the local platform (currently Chromium on Linux) and are **not** run
in CI — regenerate them whenever the art changes (the final card and table art lands in ticket
#91) and review the new PNGs before committing them.

## Browser Support

Works in any modern browser:

- Chrome / Edge 90+
- Firefox 88+
- Safari 14+

## Tech Stack

Built with vanilla HTML, CSS, and JavaScript — no frameworks and no build tools. The browser client has zero runtime dependencies: it is a single-page app whose `js/app.js` entry point imports 8 browser ES modules under `js/modules/` plus the shared `@ek/game-core` package through an import map. The optional self-hosted multiplayer server has one runtime dependency, `socket.io`. End-to-end tests (Playwright) and unit tests (Vitest) cover all game mechanics.

## License

The code in this repository is released under the [ISC License](LICENSE). It is an unofficial,
non-commercial fan project; the Exploding Kittens game, its name, and its original artwork and
text remain the property of Exploding Kittens, Inc. and are not covered by this license.
