# Exploding Kittens — Pixel-Art Style Guide

> **Status:** phase 1, agreed 2026-12-20. The single standard for all artwork in this repository.
> Derived from the graphics plan
> (`projects-main/docs/exploding_kittens/graphics_upgrade_20261220/plan.md`, §2, §4, §6) and
> tracked in issue [#94](https://github.com/yongsin91/exploding_kittens/issues/94). No new design
> decisions are made here; anything still undecided is under [Open questions](#14-open-questions).

**Audience:** whoever draws or generates an asset — human artist, Pixelorama user or local image
generator. An asset that does not follow this guide does not get merged.

## 1. Art direction

- **Chunky 8/16-bit pixel art:** readable silhouettes, few large shapes, deliberate pixel clusters.
- **Phone-first:** every asset must read at 1× on a 360 px-wide viewport, in daylight, at arm's length.
- **Fixed palette:** only the 32 colours of **Endesga 32** (§2). No colour picker, no opacity
  tricks, no "just one" off-palette gradient overlay.
- **Hard edges only:** no gradients, no blur, no drop shadows, no glow, no semi-transparent
  pixels. Shading comes from dithering between palette colours (§3).
- **Original style only** — see §12 (IP rule).

## 2. Palette — Endesga 32

Machine-readable palette: [`assets/palette/endesga32.hex`](palette/endesga32.hex) — 32 lines,
lowercase `#rrggbb`, one per line, no comments; import it in Pixelorama (_Palette → Open
palette_) or any tool that takes a plain hex list. Values and line order are fixed, and the
`.hex` file and this table always change in the same commit. Source: Lospec
["Endesga 32" by ENDESGA](https://lospec.com/palette-list/endesga-32), credited here and in
[`assets/LICENSES.md`](LICENSES.md).

The order below **is** the palette index order in the `.hex` file (index 1 = line 1). Refer to
colours by index when specifying an asset ("the face uses 4 colours: 12, 13, 14, 26").

| Idx   | Ramp            | Hex codes                                                             | Usage note                                                                    |
| ----- | --------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1–7   | Earth / skin    | `#be4a2f` `#d77643` `#ead4aa` `#e4a672` `#b86f50` `#733e39` `#3e2731` | Fur, skin, wood, cardboard, table. 1–2 warm bases, 3–4 highlights, 5–7 shade. |
| 8–9   | Red             | `#a22633` `#e43b44`                                                   | Danger, explosion, attack, damage marks. 8 = shadow, 9 = primary.             |
| 10–12 | Orange / yellow | `#f77622` `#feae34` `#fee761`                                         | Fire, sparks, warmth, warm light. 12 = brightest highlight.                   |
| 13–16 | Green           | `#63c74d` `#3e8948` `#265c42` `#193c3e`                               | Foliage, defuse/safety accents, background plants, near-black teal shadow.    |
| 17–18 | Blue            | `#124e89` `#0099db`                                                   | Cool glow, night, water, see-the-future.                                      |
| 19    | Cyan            | `#2ce8f5`                                                             | Magic glint only — ≤ ~2 % of an asset's pixels. Use sparingly.                |
| 20–25 | White / grey    | `#ffffff` `#c0cbdc` `#8b9bb4` `#5a6988` `#3a4466` `#262b44`           | Metal, stone, neutral props, chrome; 25 = darkest non-outline fill.           |
| 26    | Outline         | `#181425`                                                             | **The outline colour.** Every silhouette outline uses it.                     |
| 27–30 | Purple / pink   | `#ff0044` `#68386c` `#b55088` `#f6757a`                               | 27 = Nope/cancel signal, 28–29 = purple magic/rainbow-cat, 30 = soft pink.    |
| 31–32 | Earth / skin    | `#e8b796` `#c28569`                                                   | Extra light/mid skin and fur transition between 4 and 5.                      |

## 3. Outlines and shading

- **1-px outline** in `#181425` (index 26) around every solid form, including internal
  separations that must read as separate shapes. Never pure black — `#181425` _is_ this
  palette's black.
- Outline width never scales with the object; it is 1 px at base size. Do not draw 2-px
  "so it shows up" outlines — scale the whole element (§4).
- **Shade in bands, dither between bands:** 2–4 palette colours per object (light side / base /
  shadow), staying inside one ramp (§2) — darkest values are 7, 25 and 26, never an invented
  blend. Where two bands meet, dither one of the two adjacent colours — 50 % checkerboard for a
  soft transition, a short broken line for a hard one.
- **Light comes from the top-left**, consistently across every asset in the game.
- **No antialiasing, ever.** If a tool smooths edges, turn it off or quantise back to hard edges
  before committing.
- No baked text, lettering or logos (names are DOM text, §5).

## 4. Base sizes and display scaling

Art is authored at these **base sizes** and displayed **only at integer multiples** (1×, 2×,
3×, …). Fractional scaling of pixel art is a bug.

| Asset                | Base size    | Aspect | Typical phone display           |
| -------------------- | ------------ | ------ | ------------------------------- |
| Card face / back     | **80 × 112** | 5:7    | 1× in hand, 2× in the play area |
| Icon (action/effect) | **32 × 32**  | 1:1    | 1× in buttons and card corners  |
| Avatar (player/AI)   | **48 × 48**  | 1:1    | 1× in the player list           |
| Table tile           | **64 × 64**  | 1:1    | 1× as a repeated/placed tile    |

- Author at 1× base size; never author at 2× and downscale.
- The renderer sets whole-number CSS `width`/`height` plus `image-rendering: pixelated`
  (ticket [#90](https://github.com/yongsin91/exploding_kittens/issues/90)). No `srcset`, no
  `image-set`, no SVG assets.
- On fractional device-pixel ratios (e.g. 1.5) a few pixels land unevenly. That is accepted
  (plan §9); do not compensate by drawing at non-integer scales.

## 5. Cards

- **Canvas:** 80 × 112 px (5:7), transparent background **outside** the outline.
- **The frame is not part of the image.** Border/bevel is drawn by CSS (`border-image`) in
  ticket #90. The face image is the **artwork area only** — no card border, corner radius, paper
  texture, inner shadow or back pattern baked into a face PNG.
- **Safe area for the card name:** the bottom **20 px** band (`y = 92 … 111`, full width) is
  reserved for the DOM card-name text. Keep it visually quiet — a flat single palette colour or
  a simple dithered field; no important detail, no dark-on-dark pattern, no outline crossing it.
  The name is rendered as text, never as pixels, by the artist.
- **Inner margin:** keep every important shape at least **2 px** inside the outer outline so the
  CSS frame can never clip it.
- **Composition:** one clear subject, centred, filling ~60–85 % of the canvas. The silhouette
  must stay identifiable at 1× with the name band blanked out.
- **13 faces**, existing card names unchanged: `exploding_kitten`, `defuse`, `nope`, `attack`,
  `skip`, `favor`, `shuffle`, `see_the_future`, `tacocat`, `cattermelon`, `hairry_potato`,
  `beard_cat`, `rainbow_cat`.
- File names follow the card type: `assets/cards/<card-type>.png`, back `assets/cards/back.png`.

## 6. Icons (32 × 32)

- An icon is a **simplified reduction of the face**, not a second illustration: same subject,
  same light direction, same colours, fewer details.
- **Recognisable at 1× on a phone** — if it only reads at 2×, simplify. Budget: ~8 × 8 px of
  detail, ≤ 6 palette colours, subject centred with a 1–2 px margin.
- 1-px `#181425` outline, transparent background. Icons are also shown small in card corners,
  so they must not rely on fine dithering to read.

## 7. Avatars (48 × 48) and table tiles (64 × 64)

- **Avatars:** bust/half-body, facing the viewer, transparent background, 1-px outline. Humans
  and AI share lighting and palette; distinguish them by silhouette and accent colour, not by
  detail density.
- **Table tiles:** one tile per file, `assets/table/<name>.png`. No baked drop shadows or
  gradients. Where the renderer repeats a tile it must tile seamlessly: matching edges, and the
  outermost pixel row/column must be palette colours, never transparent.

## 8. Sprite sheets (phase 2 — layout fixed now, sheets ship later)

Phase-1 assets are authored **sheet-ready**: frame 1 is the finished still, motion planned so the
later sheet needs no redraw.

- **Format:** one horizontal strip per effect, frames left to right.
- **Frame size** = the base size of the object (§4): 80 × 112 card effects, 32 × 32 icons,
  64 × 64 table effects, 48 × 48 avatars.
- **Sheet size** = `(frames × frame width) × frame height`; no padding, no gaps, no per-frame
  offsets — every frame sits on the same pixel grid.
- **8–12 frames per effect**, one file per effect, one palette, one pixel grid.
- **Frame 1 is the idle / rest frame** — exactly the still that phase 1 shows; the renderer keeps
  it visible when nothing animates.
- **Naming:** `assets/effects/<name>-<effect>.png`, e.g.
  `assets/effects/exploding_kitten-detonate.png`, `assets/effects/defuse-spark.png`,
  `assets/effects/nope-shake.png`, `assets/effects/shuffle-shuffle.png`,
  `assets/effects/deck-draw.png`. `<name>` is the card type (or `deck`, `table`, `avatar`),
  `<effect>` a lowercase verb.
- **Forbidden in a sheet:** smooth cross-fades, motion blur, particle trails, per-frame colours
  outside the palette. Motion is stepped and chunky, readable at 1×.
- Sheets stay at 1× base size; the renderer scales the element by integers and steps frames with
  CSS `steps()` on `background-position`.

## 9. Export checklist (per asset)

1. Canvas is exactly the base size from §4 — no "close enough".
2. **PNG-8 / indexed**, **≤ 32 colours**, every colour from `assets/palette/endesga32.hex`.
3. **No antialiasing:** every pixel fully opaque or fully transparent (alpha 0 or 255); no
   semi-transparent pixels, no soft edges.
4. No gradients, blur, drop shadows or glow.
5. Background transparent outside the outline (table tiles excepted, §7).
6. 1-px `#181425` outline present and unbroken.
7. Card faces: name band (§5) clear, no frame drawn into the image.
8. Checked visually at 1× and 2× on a phone-sized viewport.
9. A row exists in [`assets/LICENSES.md`](LICENSES.md) **before** the PNG is committed.
10. Committed together with its manifest entry (tickets [#87](https://github.com/yongsin91/exploding_kittens/issues/87) / #90).

## 10. Repository layout for art

```
assets/
├── cards/<card-type>.png       # 13 faces + back.png, 80×112
├── icons/<name>.png            # 32×32 action/effect icons
├── table/<name>.png            # 64×64 table tiles
├── avatars/<name>.png          # 48×48 (phase 3)
├── effects/<name>-<effect>.png # horizontal sheets (phase 2)
├── fonts/<family>.woff2 + OFL  # ticket #89
├── palette/endesga32.hex       # the palette (§2)
├── STYLE_GUIDE.md              # this file
└── LICENSES.md                 # source + licence per asset (§11)
```

Names are lowercase: `snake_case` for card types (matching the JS card types), `kebab-case` for
multi-word icon/effect names.

## 11. Licensing

Every asset needs a row in [`assets/LICENSES.md`](LICENSES.md): source (pack name + URL, or "own
art"), author, licence, attribution required. **No asset without its row**, and only **CC0, MIT
or OFL** material is accepted. See that file for the "how to add an asset" steps.

## 12. IP rule — original style only

- **Never imitate** The Oatmeal's or Exploding Kittens Inc.'s illustrations, characters,
  lettering, box art or logo. No tracing, no "in the style of", no copied poses or gags.
- **Card names stay** (`tacocat`, `cattermelon`, `hairry_potato`, `beard_cat`, `rainbow_cat`, …)
  — names are game rules, not art. The depictions are ours.
- Never prompt an image model with an artist's or the official game's name; describe generic
  subjects ("chunky pixel-art taco-shaped cat, 1-px dark outline, 32-colour palette").
- Record the licence of every model/LoRA used for generation in `LICENSES.md`.
- If an asset looks close to official art, redraw it. Doubt means redraw.

## 13. Typography

Fonts are **not** specified here. The pixel display font (headings, card names), the system sans
for body text, the `--font-display` / `--font-body` variables and the self-hosting rules live in
ticket [#89](https://github.com/yongsin91/exploding_kittens/issues/89) (`styles/fonts.css`). Art
simply leaves the name band (§5) clear for that font and never bakes lettering into a PNG.

## 14. Open questions

Raise these on [#94](https://github.com/yongsin91/exploding_kittens/issues/94); update this file
when a decision is made.

- **Sourcing split (chrome vs. faces):** the plan's "hybrid" sourcing is still _pending final
  confirmation_ (plan §2); which chrome assets are recoloured CC0 packs and which are drawn from
  scratch is not fixed.
- **Card back:** own full artwork (`assets/cards/back.png`) vs. CSS-generated frame + pattern is
  not settled with ticket #90.
- **Table tiles:** seamless texture repeated by CSS vs. a placed grid of tiles — determines
  whether every tile must match on all four edges.
- **Dither standard:** 50 % checkerboard is the default; an ordered 4 × 4 Bayer pattern for large
  areas is neither adopted nor forbidden.
- **Per-effect frame counts** within the 8–12 range, and the `steps()` frame timings for phase 2.
- **Avatar set:** how many distinct AI avatars, and how they map to AI personalities (phase 3).
