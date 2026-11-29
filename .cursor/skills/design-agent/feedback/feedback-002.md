# Feedback 002 — Home + shell after generator 002

Evaluator only. Live `/?view=home&r=2` at 1440×900 after rebuild. Read section order via DOM (`Try an example` → `You and the agent` → `Continue`). Clicked Power electronics: Buck, Boost, and Three-phase rectifier visible. No "Continue learning". Breadcrumb text empty but a `navigation` named Breadcrumb still exists in the tree.

## Prior items (feedback-001)

| # | Item | Status |
|---|---|---|
| 1 | Continue learning on Home | Closed — heading absent from main |
| 2 | Collab buried | Closed — h2 order is examples, You and the agent, Continue |
| 3 | Top bar repeats Home | Closed — crumb string is empty; no "Home" label in top bar |

## Scores

| Criterion | Score | Screen evidence |
|---|---|---|
| Portrayal | 8 | Region "You and the agent" with Agent builds / You edit / The lab decides sits under examples; "Open the series RLC step" before Continue. |
| Honesty | 8 | "Connect an agent" still present; no Agent connected claim. |
| Fit | 8 | Home sections match playbook: composer, examples, collab, Continue. No curriculum block. |
| Craft | 6 | Empty `navigation` "Breadcrumb" landmark remains on Home with no crumbs. |

Weighted: **7.7**. Fail — open defect.

## Open defects

1. **Empty breadcrumb landmark (Craft).** Where: product top bar on Home. Sees: accessibility tree still has Breadcrumb nav with no children. Criterion: Craft. Fix: in `TopBar.jsx`, render the breadcrumb `<nav>` only when `crumbs.length > 0`.

## Checks that held

- Pack filter shows rectifier example.
- Section order places collab above Continue.
- No Continue learning on Home.
