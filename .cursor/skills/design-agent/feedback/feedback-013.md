# Feedback 013 — Cross-product walk (light + dark)

Evaluator only. Live UI at 1440×900. Full navigation (reload) between routes.

## What was done

- Light theme: Home (`Connect an agent`, `You and the agent`, primary `Solve`), Problems (`All (12)` / `Checked (12)` / `Unchecked (0)`), Series RLC step (`Checked` strip + `Vc,peak = 11.630 V`), Rectifiers lab (`Vo avg`, canvas), Learn (`Semesters` rail, `Your degree, semester by semester`), Gallery (`Figures checked by the engines.`, 13 images), Settings Appearance / Engines (`Available` / `Not installed`).
- Keyboard: Ctrl+K opens Command palette; Escape closes; Ctrl+B toggles `is-sidebar-collapsed` (aside width 56px).
- Dark theme via Appearance → Dark: `data-theme=dark`, body `rgb(18, 18, 17)` on Home, Problems, Series RLC, Rectifiers, Learn, Gallery, Engines. Same labels; no `Agent connected`.
- Gate screens revisited after theme switch; tokens stayed on `--bg` family.

## Scores

| Criterion | Score | Screen evidence |
|---|---|---|
| Portrayal | 8 | RLC strip still reads `Checked` with engine story; lab still moves Vo with α; Home still `You and the agent`. |
| Honesty | 6 | On full load to `/?view=problems`, sidebar Recent shows `No problems yet.` while runs are still fetching (same flash on Gallery/Settings first paint). |
| Fit | 8 | Light and dark share cobalt notebook tokens; one TopBar primary (`New problem` / problem actions); no gradient or glass. |
| Craft | 7 | Ctrl+K and Ctrl+B work; empty/error/loading elsewhere use MascotState; Recent empty copy races loading. |

Weighted: **7.25**. Not cleared — open defect below.

## Prior items

Cross-product is the first pass for this commit; no prior open list.

## Open defects

1. **Sidebar Recent lies while runs load** — On every hard navigation, first paint shows `No problems yet.` under Recent even though `useRunsList` is still `loading` and a filled list appears seconds later. Fails Honesty (and Craft). Smallest fix: pass `runsLoading` into `Sidebar`; while `loading && recent.length === 0`, show a loading hint (or nothing), and reserve `No problems yet.` for `!loading && !seeding && recent.length === 0`.

## Checks that held

- No fake `Agent connected` in light or dark.
- Status chips and RLC strip use the word `Checked`, not color alone.
- Theme switch sticks (`localStorage` / `data-theme`).
- Command palette and sidebar toggle respond to keyboard.
- Engines table keeps Available / Not installed wording in dark.
- Gallery copy stays `Figures checked by the engines.`
