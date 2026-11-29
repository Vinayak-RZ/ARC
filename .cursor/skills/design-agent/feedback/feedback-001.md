# Feedback 001 — Home + shell after generator 001

Evaluator only. Live UI at `http://127.0.0.1:8765/?view=home` after rebuild. Viewport 1440×900. Cleared `arc-sidebar-collapsed`, reloaded, clicked Power electronics pack filter (saw Buck / Boost / Three-phase rectifier), clicked Connect an agent (URL `?view=settings`, main text "Settings" / "Agents" / `electrical-engineer mcp`).

## Prior items (feedback-000)

| # | Item | Status |
|---|---|---|
| 1 | Stop claiming agent connected | Closed — sidebar label is "Connect an agent"; opens Settings |
| 2 | Sidebar expanded at 1280+ on first visit | Closed — labels Home / Learn / Connect an agent visible after clear |
| 3 | Remove recipe-count grid | Closed — no "What Arc can do" heading |
| 4 | Continue as rows | Closed — Continue is `listitem` rows with Checked |
| 5 | Three beats + open rlc-step | Closed — "You and the agent" + "Open the series RLC step" |

## Scores (Home + shell)

| Criterion | Score | Screen evidence |
|---|---|---|
| Portrayal | 6 | "You and the agent" lists Agent builds / You edit / The lab decides, and "Open the series RLC step" is on the page — but after Continue learning (four semester rows) and Continue (three runs), so the clip story sits below the fold at 900px height. |
| Honesty | 8 | No "Agent connected". Connect an agent lands on Settings Agents with the MCP copy block. |
| Fit | 5 | Playbook §3.2 Home is composer, examples, Continue, agent line. Live Home also ships "Continue learning" (EEC-301 …) which belongs on Learn. |
| Craft | 6 | Pack filter works. Top bar still shows the word "Home" while the workspace already has the page; playbook §3.1 says the page title is not repeated in the top bar. |

Weighted: **6.25**. Fail — open defects remain.

## Open defects (generator may touch Home + shell only)

1. **Continue learning on Home (Fit).** Where: under Try an example. Sees: heading "Continue learning" and four subject rows. Criterion: Fit. Fix: remove that section from `HomePage.jsx`. Learn owns the curriculum.

2. **Collab buried (Portrayal).** Where: bottom of Home. Sees: the three beats only after scrolling past learning and Continue. Criterion: Portrayal. Fix: after removing Continue learning, keep "You and the agent" immediately under the example grid (before Continue), so the handoff is visible without a long scroll.

3. **Top bar repeats Home (Craft).** Where: product top bar. Sees: breadcrumb or title "Home" while the page already says Ask a problem. Criterion: Craft. Fix: on view=home, TopBar shows no page-name crumb (empty or brand-only), matching playbook §3.1.

## Do not do yet

Problem page, Studio, other labs. Do not embed the README GIF.
