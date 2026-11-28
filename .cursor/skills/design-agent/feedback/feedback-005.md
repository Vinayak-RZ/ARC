# Feedback 005 — Problems list + detail cleared

Evaluator only. Live after rebuild.

Done:

- `/?view=problems&r=2` — Status chips `All (12)` pressed, `Checked (12)`, `Unchecked (0)`. Row title attribute is `Series RLC step`. Zero Copy problem id buttons.
- Opened `5dgy-20261128T202218Z` — heading Series RLC step, `Vc,peak = 11.630 V`, Made by Agent, tabs Work/Figures/Diagram/Activity. Activity shows Diagnostics disclosure (ids behind it). No `lab_verify` in API for this install; Simulated vs derived correctly absent.

## Prior items (feedback-004)

| # | Item | Status |
|---|---|---|
| 1 | Status filter stuck | Closed — All / Checked / Unchecked; default All |
| 2 | Raw id tooltip | Closed — title is display title |
| 3 | Copy problem id | Closed — button gone |

## Scores

| Criterion | Score | Screen evidence |
|---|---|---|
| Portrayal | 7 | Answer line and Made by Agent / Checked. Sim-vs-derived not shown because payload has no lab_verify — honest absence. |
| Honesty | 8 | Status chips include Unchecked count; no raw id in list chrome. |
| Fit | 8 | List matches playbook filters; Diagnostics holds engine detail. |
| Craft | 8 | Chips press state correct; tabs switch. |

Weighted: **7.75**. Cleared — no open UI defects on Problems for this environment.

## Checks that held

- All / Checked / Unchecked chips.
- Problem detail answer + Agent attribution.
- No fabricated lab verify panel.
