# 🐱 Exploding Kittens — Game Rules

The complete, authoritative rules for this browser-based Exploding Kittens implementation. All rules below reflect the actual behaviour coded in the game engine.

---

## 🎯 Objective

Be the last player standing. If you draw an Exploding Kitten and can't defuse it, you're out of the game. The last player who hasn't exploded wins.

---

## 🎲 Setup

### Players

- **2–5 players** supported.
- Two game modes:
    - **AI Mode** — Play solo against 1–4 computer opponents (Easy / Medium / Hard).
    - **Hot-Seat Mode** — Pass the device between human players. Privacy screens hide each player's hand between turns.

### The Deck

The deck is **52 base cards** plus a variable number of Exploding Kittens. The Exploding Kitten count **scales with player count** — there is always exactly **one fewer Exploding Kitten than players**, so someone always wins.

### Card Counts

| Card                    | Count       | Category | Scales with Players? |
| ----------------------- | ----------- | -------- | -------------------- |
| 💥 Exploding Kitten     | players − 1 | Special  | ✅ Yes               |
| 🔧 Defuse               | 6           | Special  | ❌ Fixed             |
| 🚫 Nope                 | 5           | Action   | ❌ Fixed             |
| ⚔️ Attack               | 4           | Action   | ❌ Fixed             |
| ⏭️ Skip                 | 4           | Action   | ❌ Fixed             |
| 🎁 Favor                | 4           | Action   | ❌ Fixed             |
| 🔀 Shuffle              | 4           | Action   | ❌ Fixed             |
| 🔮 See the Future       | 5           | Action   | ❌ Fixed             |
| 🌮 Tacocat              | 4           | Cat      | ❌ Fixed             |
| 🍉 Cattermelon          | 4           | Cat      | ❌ Fixed             |
| 🥔 Hairy Potato Cat     | 4           | Cat      | ❌ Fixed             |
| 🧔 Beard Cat            | 4           | Cat      | ❌ Fixed             |
| 🌈 Rainbow-Ralphing Cat | 4           | Cat      | ❌ Fixed             |

### Deck Size by Player Count

| Players | Exploding Kittens | Total Deck Size | Defuses in Deck (after dealing) |
| ------- | ----------------- | --------------- | ------------------------------- |
| 2       | 1                 | 53              | 4                               |
| 3       | 2                 | 54              | 3                               |
| 4       | 3                 | 55              | 2                               |
| 5       | 4                 | 56              | 1                               |

> All non-EK card counts are fixed regardless of player count. Only the Exploding Kitten count changes.

### Dealing

1. Exploding Kittens are removed from the deck before dealing.
2. Each player receives a **starting hand of 5 cards**: 4 random cards + 1 Defuse.
3. The remaining Defuses (6 − player count) and all Exploding Kittens are shuffled back into the draw pile.
4. In AI Mode, the human player (Player 1) goes first. In Hot-Seat Mode, the starting player is chosen randomly.

---

## 🔄 Turn Structure

On your turn you may play **any number of cards** (up to 3 per turn for AI players), then you **must** end your turn by either:

- **Drawing a card** from the top of the draw pile (this is the default way to end your turn), or
- **Playing a Skip or Attack** card, which ends your turn without drawing.

### What you can do on your turn

1. **Play one or more action cards** — Each card effect resolves before you can play another. Most actions can be Noped by other players (see Nope section).
2. **Play a cat combo** — Combine 2, 3, or 5 cat cards for a special effect.
3. **Draw a card** — Ends your turn. If it's an Exploding Kitten, see the Exploding Kitten section.

### Important: You can play multiple cards before drawing

You are not limited to one card per turn. You may chain multiple actions (e.g., See the Future → Favor → then draw) as long as each resolves before the next.

---

## 🃏 Card Effects

### 🔧 Defuse

- **Cannot be played voluntarily.** It is only used when you draw an Exploding Kitten.
- When you draw an Exploding Kitten, if you have a Defuse, you must play it to survive.
- After defusing, you place the Exploding Kitten **back into the draw pile at any position** you choose (top, bottom, or anywhere in between).
- If you have no Defuse when you draw an Exploding Kitten, you explode and are eliminated.

### 💥 Exploding Kitten

- **Cannot be played from your hand.** It only enters play when drawn from the deck.
- If drawn with a Defuse in hand → you survive and reinsert the kitten.
- If drawn without a Defuse → you are eliminated immediately. Your hand goes to the discard pile and you are out of the game.

### ⚔️ Attack

- Ends your turn **without drawing**.
- The next player must take **2 turns** (draw twice) instead of 1.
- **Attack Stacking:** If you are under attack and play an Attack card, the next player takes your remaining turns (minus 1) **plus 2**. Chain attacks to pile on the pressure!
    - Example: You have 2 attack turns remaining. You play Attack. Next player takes (2 − 1) + 2 = **3 turns**.
- **Can be Noped.**

### ⏭️ Skip

- Ends your turn **without drawing**.
- **Under Attack:** Skip ends only **one** attack turn. If you still have remaining attack turns, you must take another turn (draw or play again). Skip does **not** cancel the entire attack — it only skips one draw.
- **Can be Noped.**

### 🎁 Favor

- Force **any other player** to give you 1 card from their hand.
- The **target player chooses** which card to give you (they pick the least valuable card).
- In Hot-Seat Mode, the target player gets a private screen to select the card.
- **Can be Noped.**

### 🔀 Shuffle

- Shuffles the draw pile using a Fisher-Yates shuffle.
- The entire draw pile is randomized.
- **Can be Noped.**

### 🔮 See the Future

- Peek at the **top 3 cards** of the draw pile, in the order they will be drawn (top card first).
- Only you see these cards. In Hot-Seat Mode, the cards are shown on a private peek modal.
- The AI (Hard difficulty) remembers peeked cards and uses them for decision-making. Peek memory is cleared when the deck is shuffled or the player draws a card.
- **Can be Noped.**

### 🚫 Nope

- **Cancel any other player's action** — any card, any combo, anytime.
- **Cannot cancel** an Exploding Kitten draw or a Defuse.
- You **cannot Nope your own action** (the first Nope must come from another player).
- You **cannot Nope your own Nope** (consecutive Nopes by the same player are not allowed).
- See the **Nope System** section below for full stacking rules.

---

## 🐱 Cat Cards & Combos

Cat cards have **no individual effect**. They are only useful when played as part of a combo. All combos **can be Noped** by other players.

### Two of a Kind

- **Requirement:** 2 cat cards with the same icon (e.g., 2 × Tacocat).
- **Effect:** Steal **1 random card** from any player's hand.
- The stolen card is selected randomly — neither player chooses.

### Three of a Kind

- **Requirement:** 3 cat cards with the same icon (e.g., 3 × Cattermelon).
- **Effect:** **Name a card type**, then steal that card from a target player's hand if they have it.
- You choose the card type to steal. If the target doesn't have that card, the combo has no effect (cards are still consumed).

### Five Different Cards

- **Requirement:** 5 cat cards, each with a **different** icon (one of each: Tacocat, Cattermelon, Hairy Potato Cat, Beard Cat, Rainbow-Ralphing Cat).
- **Effect:** Search the **discard pile** and take **any 1 card** of your choice.
- This is the only way to retrieve cards from the discard pile.

---

## 🚫 Nope System

### How Nope Works

When a player plays a card or combo that can be Noped, a **Nope window** opens:

- All eligible players (alive, holding a Nope card, not the original actor) get a chance to Nope.
- The Nope window lasts **5 seconds**. If no one Nopes within 5 seconds, the action proceeds.
- The timer **resets** each time someone plays a Nope (giving others a chance to counter-Nope).

### Nope Stacking

- Each Nope card played toggles the action's state.
- **Odd number of Nopes** → the action is **CANCELLED**.
- **Even number of Nopes** (including 0) → the action **PROCEEDS**.

| Nopes Played | Result                          |
| ------------ | ------------------------------- |
| 0            | Action proceeds                 |
| 1            | Action cancelled                |
| 2            | Action proceeds (Nope the Nope) |
| 3            | Action cancelled                |
| 4            | Action proceeds                 |

### Nope Restrictions

- You **cannot Nope your own action.**
- You **cannot Nope your own Nope** (no consecutive Nopes by the same player).
- You **can Nope any other player's Nope.**
- Exploding Kitten draws and Defuse placements **cannot be Noped.**

---

## 💥 Exploding Kitten & Defuse Flow

```
Player draws a card
  ├─ Normal card → added to hand, turn ends
  └─ Exploding Kitten
      ├─ Has Defuse → must play it
      │   └─ Choose position to reinsert EK in draw pile → turn ends, next player
      └─ No Defuse → player is ELIMINATED
          └─ Hand goes to discard pile → check win condition → next player
```

### Defuse Placement Strategy

When you defuse an Exploding Kitten, you choose where to put it back:

- **Top of deck** — Punish the next player immediately.
- **Bottom of deck** — Delay the threat as long as possible.
- **Middle of deck** — A calculated risk; someone will hit it eventually.

The AI uses difficulty-based logic for placement (Easy = random, Medium = strategic, Hard = threat-aware).

---

## ⚔️ Attack Mechanics (Detailed)

### Attack Stacking Flow

```
Player A plays Attack → pendingAttackForNext = 2 (or remaining − 1 + 2 if under attack)
  → A's turn ends → advance to Player B
  → B's turn starts: attackTurnsRemaining = 2
  → B takes a turn (draw or play a card)
  → B's turn ends:
      ├─ If attackTurnsRemaining > 1 → decrement, B goes again
      └─ If attackTurnsRemaining ≤ 1 → reset to 0, advance to next player
```

### Skip Under Attack

- Playing Skip while under attack ends **one** attack turn.
- If you still have remaining attack turns, the same player must take another turn.
- Skip does **NOT** cancel the entire attack — it only skips one of the required draws.

### Counter-Attacking

- If you're under attack and play an Attack card, you pass **your remaining turns (− 1) + 2** to the next player.
- This is the most effective way to escape an attack — pass the burden along and add extra turns.

---

## 🏆 Win Condition

- When a player is eliminated, the game checks if **1 or fewer players remain alive**.
- If only **1 player** is alive, that player is declared the **winner** and the game ends.
- If all players are somehow eliminated simultaneously (edge case), the last player to be eliminated wins.

---

## 🤖 AI Difficulty Levels

### Easy

- Random card selection. No strategy.
- Will occasionally play cards with no benefit.

### Medium

- **Priority 1 — Survival:** If an Exploding Kitten is on top of the deck (from peek memory), play Skip or Attack.
- **Priority 2 — Disruption:** Attack when the next player has few cards.
- **Priority 3 — Information:** See the Future when the deck is getting small.
- **Priority 4 — Card Advantage:** Favor the player with the most cards.
- **Priority 5 — Combos:** Two/Three of a Kind when available.
- **Priority 6 — Risk Mitigation:** Skip when the deck is dangerous.

### Hard

- **Card Counting:** Tracks Exploding Kitten probability (remaining EKs / draw pile size).
- **Threat Assessment:** Prioritises survival when EK probability > 30%.
- **Deck Manipulation:** Plays Shuffle when the deck order is unfavourable.
- **Peek Memory:** Remembers the top 3 cards after See the Future and uses them for decisions. Clears memory on shuffle or draw.
- **Nope Strategy:** Decides whether to Nope based on action impact assessment.

### AI Turn Timing

- AI actions are delayed by **1.5 seconds** for readability.
- AI can play up to **3 cards per turn** before drawing.
- AI Nope decisions are made **1 second** after a nopeable action.

---

## 📱 Hot-Seat Mode

In Hot-Seat Mode, multiple human players share one device:

- A **pass screen** appears between turns, hiding the previous player's hand.
- The next player taps to reveal their hand and take their turn.
- During **Favor**, the target player gets a private screen to choose which card to give.
- During **Nope windows**, each eligible player is prompted in turn order.
- Starting player is chosen **randomly** (unlike AI Mode where the human always goes first).

---

## 📋 Quick Reference

### Turn at a Glance

1. Play any number of action cards and/or combos (each must resolve first).
2. End your turn by **drawing a card** OR playing **Skip/Attack**.
3. If you draw an Exploding Kitten → Defuse or die.

### What Can Be Noped?

| Action                | Nopeable? |
| --------------------- | --------- |
| Attack                | ✅ Yes    |
| Skip                  | ✅ Yes    |
| Favor                 | ✅ Yes    |
| Shuffle               | ✅ Yes    |
| See the Future        | ✅ Yes    |
| Two of a Kind         | ✅ Yes    |
| Three of a Kind       | ✅ Yes    |
| Five Different        | ✅ Yes    |
| Exploding Kitten draw | ❌ No     |
| Defuse placement      | ❌ No     |

### Nope Stacking Quick Guide

- **Even** Nopes = action happens.
- **Odd** Nopes = action cancelled.
- Can't Nope yourself. Can't Nope your own Nope.

---

_These rules are compiled from the game's source code and reflect the actual implementation. For technical architecture details, see [TECHNICAL.md](TECHNICAL.md). For a quick-start guide, see [README.md](README.md)._
