# Asset Licence Register

Every image, font and palette file in `assets/` is listed here with its source, author and
licence. **No asset may be committed without a row in this table.** See also
[`STYLE_GUIDE.md`](STYLE_GUIDE.md) §11 and the graphics plan
(`projects-main/docs/exploding_kittens/graphics_upgrade_20261220/plan.md`, §2).

Tracked in issue [#88](https://github.com/yongsin91/exploding_kittens/issues/88) /
[#94](https://github.com/yongsin91/exploding_kittens/issues/94). Last reviewed: 2026-12-20.

- **In use** — the file exists in this repo.
- **Planned** — the asset will be used by a later ticket; the row is pre-filled so that the
  licence is checked _before_ the file is fetched, not after.

## Register

| File / asset group                                                              | Source (pack name + URL, or "own art")                                                                                                        | Author                                                         | Licence                                               | Attribution required                                     | Notes                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `assets/cards/*.png`, `assets/icons/*.png` — **in use**                         | Own art                                                                                                                                       | Repo owner (© yongsin91)                                       | CC0-1.0 (dedicated to the public domain by the owner) | No                                                       | Final art: generator output from [#91](https://github.com/yongsin91/exploding_kittens/issues/91), see the final-art row below; the placeholders from [#87](https://github.com/yongsin91/exploding_kittens/issues/87) are gone.                                                 |
| `assets/palette/endesga32.hex` — **in use**                                     | "Endesga 32" palette — <https://lospec.com/palette-list/endesga-32>                                                                           | ENDESGA                                                        | Free to use (palette values / colour data)            | No (credit appreciated: "Endesga 32 palette by ENDESGA") | 32 hex values, factual colour data; credited in `STYLE_GUIDE.md` §2.                                                                                                                                                                                                           |
| `assets/cards/*.png` (13 faces + `back.png`), `assets/icons/*.png` — **in use** | Own art — produced procedurally by [`scripts/generate-art.js`](../scripts/generate-art.js) and quantised to Endesga 32                        | Repo owner (© yongsin91)                                       | CC0-1.0 (dedicated to the public domain by the owner) | No                                                       | Final art, ticket [#91](https://github.com/yongsin91/exploding_kittens/issues/91). `scripts/generate-art.js` is the production tool; the committed PNGs are its unedited output. Original style only — no imitation of official Exploding Kittens art (style guide §12).       |
| `assets/effects/*.png` — **in use**                                             | Own art — produced procedurally by [`scripts/generate-art.js`](../scripts/generate-art.js) (`effects` subcommand) and quantised to Endesga 32 | Repo owner (© yongsin91)                                       | CC0-1.0 (dedicated to the public domain by the owner) | No                                                       | Five 80×112-frame horizontal effect strips (`explosion`, `defuse`, `nope`, `shuffle`, `draw`), ticket [#141](https://github.com/yongsin91/exploding_kittens/issues/141). `scripts/generate-art.js effects` is the production tool; the committed PNGs are its unedited output. |
| `assets/table/felt.png` — **in use**                                            | Own art (procedural 64×64 two-tone weave, generated locally)                                                                                  | Repo owner (© yongsin91)                                       | CC0-1.0 (dedicated to the public domain by the owner) | No                                                       | Placeholder table tile from [#92](https://github.com/yongsin91/exploding_kittens/issues/92) — final art pending (owner).                                                                                                                                                       |
| `assets/table/*.png` — **planned**                                              | Own art                                                                                                                                       | Repo owner (© yongsin91)                                       | CC0-1.0 (dedicated to the public domain by the owner) | No                                                       | Final table background/tiles, ticket [#92](https://github.com/yongsin91/exploding_kittens/issues/92).                                                                                                                                                                          |
| Kenney "Playing Cards Pack" — **planned, not yet used**                         | Kenney "Playing Cards Pack" — <https://kenney.nl/assets/playing-cards-pack> (mirror: <https://opengameart.org/content/playing-cards-pack>)    | Kenney (Kenney Vleugels), <https://kenney.nl>                  | CC0 1.0 Universal                                     | No (not required — appreciated: "Credit Kenney.nl")      | Only if used: card frame/back _chrome_, recoloured to Endesga 32. Faces are our own art.                                                                                                                                                                                       |
| Kenney "Board Game Icons" — **planned, not yet used**                           | Kenney "Board Game Icons" — <https://kenney.nl/assets/board-game-icons>                                                                       | Kenney (Kenney Vleugels), <https://kenney.nl>                  | CC0 1.0 Universal                                     | No (not required — appreciated: "Credit Kenney.nl")      | Only if used: action/effect icon _chrome_, simplified to 32×32 and recoloured.                                                                                                                                                                                                 |
| `assets/fonts/pixelify-sans-*.woff2` — **in use**                               | Pixelify Sans — <https://fonts.google.com/specimen/Pixelify+Sans> (upstream: <https://github.com/eifetx/Pixelify-Sans>)                       | Stefie Justprince / The Pixelify Sans Project Authors (© 2021) | SIL Open Font License 1.1                             | No (OFL: keep the licence file, no renaming of the font) | Display font for headings, screen titles, card names and buttons; self-hosted via `styles/fonts.css` (`--font-display`), #89. Licence: `assets/fonts/OFL-PixelifySans.txt`.                                                                                                    |
| Silkscreen (`.woff2`) — **planned, not used**                                   | Silkscreen — <https://kottke.org/plus/type/silkscreen/> (Google Fonts build: <https://github.com/googlefonts/silkscreen>)                     | Jason Kottke (© 2001)                                          | SIL Open Font License 1.1                             | No (OFL: keep the licence file, no renaming of the font) | Alternative display font candidate; only Pixelify Sans ships.                                                                                                                                                                                                                  |

No asset in this repo currently requires on-screen attribution.

## How to add an asset

1. **Check the licence first.** Accepted: **CC0 1.0**, **MIT**, **SIL OFL 1.1**. Anything else
   (CC-BY-NC, "free for personal use", unknown or absent licence, AI output with unclear model
   terms) is rejected.
2. **Add the row when you commit the asset** — same PR, same commit. One row per file or file
   group (a whole pack shares one row; a recoloured pack is still the same row, with a note).
3. Fill every column: file/group, source (pack name **and** URL, or "own art"), author, licence
   (with version), attribution required (yes/no), notes. Copy the exact licence name from the
   source — do not paraphrase.
4. Mark the status in the file cell: **in use** or **planned, not yet used**.
5. If the asset came from a pack, keep the pack's licence file (`LICENSE` / `OFL.txt`) next to
   the asset in `assets/` and link it from the row.
6. If attribution is required, add the credit text to the page footer/credits section in the
   same PR and say so in the notes column.
7. Removing an asset removes its row (record the removal in the PR description). A renamed or
   replaced asset keeps its row, updated.
8. Art must still obey `STYLE_GUIDE.md` (palette, 1-px outline, base sizes, no gradients) — a
   licence check does not make an off-style asset acceptable.

**Own art** is dedicated to the public domain under CC0-1.0 by the repo owner, so no attribution
obligation is created for downstream users. Third-party CC0 material is credited anyway in the
README credits ("Credit Kenney.nl") because it is good practice, not because the licence
demands it.
