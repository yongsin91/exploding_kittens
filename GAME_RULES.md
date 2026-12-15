# 🐱 Exploding Kittens — Official Game Rules

The authoritative rule book for Exploding Kittens (Original Edition, 2–5 players, 56 cards). These are the **official rules** as published by Exploding Kittens Inc. The game implementation should be checked against this document — any deviations are findings to be reported.

> **Sources:** Official rules from [explodingkittens.com](https://ek.explodingkittens.com/how-to-play/exploding-kittens) and the printed Original Edition rule sheet.

---

## 🎯 Objective

Be the last player standing. If you draw an Exploding Kitten and can't defuse it, you're out of the game. The last player who hasn't exploded wins.

---

## 🎲 Setup

### Players

- **2–5 players.**

### The Deck (56 cards)

The deck contains 52 base cards plus a variable number of Exploding Kittens. The Exploding Kitten count **scales with player count** — there is always exactly **one fewer Exploding Kitten than players**, so someone always wins.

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

| Players | Exploding Kittens | Defuses Dealt to Players | Extra Defuses Back in Deck | Defuses Removed from Game | Total Deck Size |
| ------- | ----------------- | ------------------------ | -------------------------- | ------------------------- | --------------- |
| 2       | 1                 | 2                        | 2                          | 2                         | 51              |
| 3       | 2                 | 3                        | 2                          | 1                         | 51              |
| 4       | 3                 | 4                        | 2                          | 0                         | 51              |
| 5       | 4                 | 5                        | 1                          | 0                         | 48              |

> **Official rule:** For 2–3 player games, put only **2** of the extra Defuse Cards back into the deck and remove the others from the game. For 4–5 player games, insert all extra Defuse Cards back into the deck.

### Dealing

1. Remove all Exploding Kittens from the deck and set them aside.
2. Remove all Defuse Cards (6) from the deck and deal **1 Defuse to each player**.
3. Insert extra Defuse Cards back into the deck:
    - **2–3 players:** Put only **2** extra Defuses back, remove the rest from the game.
    - **4–5 players:** Put **all** extra Defuses back into the deck.
4. Shuffle the remaining deck and deal **7 cards face down** to each player. Each player now has a hand of **8 cards total** (7 cards + 1 Defuse).
5. Insert enough Exploding Kittens back into the deck so that there is **1 fewer than the number of players**. Remove any extra Exploding Kittens from the game.
6. Shuffle the deck and put it face down.
7. Pick a player to go first.

> **Official note:** "If your paper instructions tell you to deal out 4 cards instead of 7, don't believe them. Paper instructions are dirty liars."

---

## 🔄 Turn Structure

On your turn, do one of the following:

### Pass

Play **no cards**. End your turn by drawing a card from the top of the Draw Pile.

### Play

Play a card by placing it **face up** on top of the Discard Pile and following the instructions on the card. After you follow the instructions, you can play another card. **You can play as many cards as you'd like.** Then end your turn by drawing a card.

### Ending Your Turn

- Your turn ends when you **draw a card** from the Draw Pile (the default), OR
- You play a **Skip** or **Attack** card, which ends your turn **without drawing**.
- If you draw an Exploding Kitten, see the Exploding Kitten section.

### Hand Size

- There is **no maximum or minimum hand size**.
- If you run out of cards in your hand, there's no special action to take. Keep playing. You'll draw at least 1 more card on your next turn.

### Play Direction

Play continues **clockwise** around the table.

---

## 🃏 Card Effects

### 🔧 Defuse

- **Cannot be played voluntarily.** It is only used when you draw an Exploding Kitten.
- When you draw an Exploding Kitten, if you have a Defuse, play it instead of dying. Place the Defuse in the Discard Pile.
- Take the Exploding Kitten and, **without reordering or viewing the other cards**, secretly put it back in the Draw Pile **anywhere you'd like**.
- **Your turn is over after playing this card.**
- **Under Attack:** Defusing an Exploding Kitten only ends **ONE** of your turns. You still must take any remaining turns after defusing.
- If you have no Defuse when you draw an Exploding Kitten, you explode and are eliminated.

### 💥 Exploding Kitten

- **Cannot be played from your hand.** It only enters play when drawn from the deck.
- You must **show this card immediately** when you draw it.
- If drawn with a Defuse in hand → play the Defuse to survive and reinsert the kitten.
- If drawn without a Defuse → you are **dead**. **Discard all of your cards, including the Exploding Kitten.** You are out of the game.

### ⚔️ Attack

- **Do not draw any cards.** Instead, immediately force the next player to take **2 turns in a row**.
- Play then continues from that player. The victim takes a turn as normal (play-or-pass then draw). Then, when their first turn is over, it's their turn again.
- **Attack Stacking:** If the victim of an Attack plays an Attack on any of their turns, the new target must take **any remaining turns plus 2** (e.g., 4 turns, then 6, and so on).
- **Defuse under Attack:** If you defuse an Exploding Kitten while under attack, it only ends **ONE** of your turns. You still must take any remaining turns.
- **Can be Noped.**

### ⏭️ Skip

- **Immediately end your turn** without drawing a card.
- **Under Attack:** Skip only ends **1 of the 2 turns**. **2 Skip Cards would end both turns.**
- **Can be Noped.**

### 🎁 Favor

- Force **any other player** to give you 1 card from their hand.
- The **target player chooses** which card to give you.
- **Can be Noped.**

### 🔀 Shuffle

- Shuffle the Draw Pile thoroughly.
- **Can be Noped.**

### 🔮 See the Future

- **Privately view the top 3 cards** of the Draw Pile **without rearranging**.
- Return them to the top of the Draw Pile face down, then continue with your turn.
- **Don't show the cards to other players.**
- **Can be Noped.**

### 🚫 Nope

- **Stop any action** except for an Exploding Kitten or a Defuse Card.
- Imagine that any card beneath a Nope Card **never existed**.
- You can play a Nope on another Nope to negate it and create a Yup, and so on.
- You can play a Nope Card **at any time before an action has begun**, even if it's **not your turn**.
- Any cards that have been noped are **lost**. Leave them in the Discard Pile.
- You can even play a Nope on a **Special Combo**.

---

## 🐱 Cat Cards & Combos

Cat cards are **powerless on their own**. If you collect any **2 matching Cat Cards**, you can play them as a Pair to steal a random card from any player. They can also be used in Special Combos.

All combos **can be Noped** by other players.

### Two of a Kind

- **Requirement:** 2 matching cat cards (same type, e.g., 2 × Tacocat).
- **Effect:** Steal **1 random card** from any player's hand.
- The stolen card is selected randomly — neither player chooses.

### Three of a Kind

- **Requirement:** 3 matching cat cards (same type, e.g., 3 × Cattermelon).
- **Effect:** **Pick a player and name a card.** If they have that card, they must give one to you. If they don't have it, you get nothing.
- Cards are still consumed regardless of whether the target has the named card.

### Five Different Cards

- **Requirement:** 5 cat cards, each with a **different** type (one of each: Tacocat, Cattermelon, Hairy Potato Cat, Beard Cat, Rainbow-Ralphing Cat).
- **Effect:** Search the **Discard Pile** and take **any 1 card** of your choice.
- This is the only way to retrieve cards from the Discard Pile.

---

## 🚫 Nope System

### How Nope Works

- Nope stops any action **except** an Exploding Kitten draw or a Defuse.
- You can play a Nope **at any time before an action has begun**, even when it's not your turn.
- Any cards that have been noped are **lost** — they remain in the Discard Pile.

### Nope Stacking

- Each Nope card played toggles the action's state.
- **Odd number of Nopes** → the action is **CANCELLED**.
- **Even number of Nopes** (including 0) → the action **PROCEEDS**.

| Nopes Played | Result                                |
| ------------ | ------------------------------------- |
| 0            | Action proceeds                       |
| 1            | Action cancelled                      |
| 2            | Action proceeds (Nope the Nope = Yup) |
| 3            | Action cancelled                      |
| 4            | Action proceeds                       |

### Nope Restrictions

- **Cannot Nope** an Exploding Kitten draw.
- **Cannot Nope** a Defuse.
- You **can Nope any other player's action**, including Special Combos.
- You **can Nope another player's Nope** (creating a Yup).

---

## 💥 Exploding Kitten & Defuse Flow

```
Player draws a card
  ├─ Normal card → added to hand, turn ends
  └─ Exploding Kitten (must show immediately)
      ├─ Has Defuse → play it, place in Discard Pile
      │   └─ Secretly reinsert EK into Draw Pile anywhere → turn ends
      │       └─ Under Attack: only ends ONE turn, remaining turns still owed
      └─ No Defuse → player is ELIMINATED
          └─ Discard ALL cards (including the EK) → check win → next player
```

### Defuse Placement Strategy

When you defuse an Exploding Kitten, you choose where to put it back:

- **Top of deck** — Punish the next player immediately.
- **Bottom of deck** — Delay the threat as long as possible.
- **Middle of deck** — A calculated risk; someone will hit it eventually.

You should place the kitten **secretly** — hold the deck under the table so no one sees where you put it.

---

## ⚔️ Attack Mechanics (Detailed)

### Attack Flow

```
Player A plays Attack → does NOT draw → turn ends
  → Player B must take 2 turns in a row
  → B takes turn 1 (play-or-pass then draw, or play Skip/Attack)
  → B's turn 1 ends:
      ├─ If B drew (or Skip ended 1 turn): 1 turn remaining, B goes again
      └─ If B played Attack: new target takes remaining + 2 turns
```

### Skip Under Attack

- Playing Skip while under attack ends **one** attack turn.
- **2 Skip Cards would end both turns.**
- Skip does **NOT** cancel the entire attack — it only skips one of the required turns.

### Defuse Under Attack

- If you draw an Exploding Kitten while under attack and Defuse it, **only ONE turn ends**.
- You still must take any remaining turns after defusing.

### Counter-Attacking

- If you're under attack and play an Attack card, the new target takes **your remaining turns + 2**.
- Example: You have 2 turns remaining, play Attack → next player takes 4 turns (2 remaining + 2).

---

## 🏆 Win Condition

- When a player is eliminated, check if **only 1 player remains alive**.
- If only **1 player** is alive, that player is declared the **winner** and the game ends.
- Eventually every player will explode except for one, who wins the game.

---

## 📋 Quick Reference

### Turn at a Glance

1. **Pass:** Play no cards → draw a card → turn ends.
2. **Play:** Play any number of cards → draw a card → turn ends.
3. **Skip/Attack:** End turn without drawing.
4. If you draw an Exploding Kitten → Defuse or die.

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

- **Even** Nopes = action happens (Yup).
- **Odd** Nopes = action cancelled.
- Can be played at any time, even when it's not your turn.

### Key Numbers

| Setting           | Value                                                    |
| ----------------- | -------------------------------------------------------- |
| Players           | 2–5                                                      |
| Starting hand     | 7 cards + 1 Defuse = 8                                   |
| Defuses in deck   | 6 total (1 per player + 2 extra for 2–3p, rest for 4–5p) |
| Exploding Kittens | players − 1                                              |
| See the Future    | Top 3 cards                                              |
| Attack turns      | 2 per Attack card                                        |

---

## 📎 Digital Adaptation Notes

The following are **implementation-specific details** not part of the official rules. They represent digital adaptations and should NOT be checked against the official rule book. However, they should be noted in the findings report as "intentional deviations" if they affect gameplay.

### AI Opponents

- Three difficulty levels (Easy, Medium, Hard) with varying strategy.
- AI can play up to 3 cards per turn (official rules allow unlimited).
- AI decisions delayed 1.5s for readability.

### Hot-Seat Mode

- Pass-the-device multiplayer with privacy screens.
- Starting player randomized (official rules say "pick a player to go first").

### Nope Window

- Implementation uses a **5-second window** for Nope responses.
- Official rules allow Nope "at any time before an action has begun."
- Timer resets on each Nope played.

### Game Modes

- AI Mode: Human always goes first.
- Hot-Seat Mode: Random starting player.

---

_This document is the **official rule book** to check the game implementation against. For technical architecture details, see [TECHNICAL.md](TECHNICAL.md). For a quick-start guide, see [README.md](README.md)._
