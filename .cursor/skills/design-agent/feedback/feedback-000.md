# Feedback 000 — before any design-agent edit

Evaluator only. Evidence: `artifacts/ux-review/round-14/home-scrolled-1280-light.png`, `collab-01-run-sim-vs-derived-agrees-light.png`, and the Home, sidebar, and problem-page source. Not a score of a later diff.

## Scores (Home + shell)

| Criterion | Score | Why |
|---|---|---|
| Portrayal | 3 | "What Arc can do" is a recipe count. The agent block is two gray sentences. The clip's story (build, edit, agree or differ) is not on this page. |
| Honesty | 2 | Sidebar and Home both say "Agent connected". Nothing in the UI observes a coding agent. The control does not navigate. |
| Fit | 5 | Tokens match the notebook. The page still adds a card grid the playbook leaves off Home, and Continue is a second card style. First visit collapses the sidebar, so at 1280 the nav is an unlabeled icon rail. |
| Craft | 6 | Examples share one thumb language. Hierarchy on the composer is clear. Dead controls and a false status fail the rest. |

Weighted: **3.8**. Fail. Threshold 7.0.

The series RLC problem page is the bar (portrayal 8 on that screen alone). Do not restyle it in this pass.

## Generator may touch

Home (`ui/src/pages/HomePage.jsx`) and the shell status that lies on every page (`ui/src/shell/Sidebar.jsx`, sidebar default in `ui/src/store.js`). Styles only as far as those elements need.

## Do this

1. Stop saying the agent is connected. The sidebar item opens Settings and says how to connect one.
2. First visit at 1280 and wider starts with the sidebar expanded. A stored choice still wins.
3. Remove the recipe-count grid. Pack chips already filter examples.
4. Continue is rows, same pattern as Learn, not another card grid.
5. Replace the agent footnote with the three beats of the clip, in the notebook voice, and one secondary action that runs the real `rlc-step` example. No GIF, no hero, no second filled button.

## Do not do yet

Other labs (rectifier, control, dispatch) still do not tell the same handoff. That is the next review, after this page is scored again. Do not invent checks.
