# Feedback 004 — Problems list + problem detail (initial)

Evaluator only. Live UI at 1440×900.

Done on the machine:

- Opened `/?view=problems&r=1` — table with 12 rows, status chip text exactly `Checked (12)` only.
- Opened Series RLC sample — answer `Vc,peak = 11.963 V`, tabs Work/Figures/Diagram/Activity, no Simulated vs derived block.
- POSTed `/api/examples/rlc-step/run` → `5dgy-20261128T202218Z`, opened it — `Vc,peak = 11.630 V`, Checked strip, Work steps Agent/Engine. API JSON for that run has no `lab_verify` or `lab` keys in this environment.

## Scores

| Criterion | Score | Screen evidence |
|---|---|---|
| Portrayal | 6 | Problem page shows Made by Agent and Checked with a number (`11.630 V`). Simulated vs derived is absent because this install's run payload has no `lab_verify` — cannot invent the panel. |
| Honesty | 4 | Problems list status group only offers `Checked (12)`. Default filter is checked; there is no All or Unchecked control, so unchecked runs are hidden with no way to surface them. Row `title` and a Copy action expose the raw run id (playbook: no raw ids on the user surface). |
| Fit | 5 | Table columns match the playbook. Status filter does not (playbook wants status chips you can clear). |
| Craft | 6 | Loading/error/empty exist in source. List toolbar works. Stuck status chip fails craft for filters. |

Weighted: **5.15**. Fail.

## Open defects (generator: ProblemsPage + related shell only for list; ProblemDetail only if a named defect)

1. **Status filter stuck on Checked (Honesty + Fit).** Where: Problems toolbar Status group. Sees: only `Checked (12)`. Criterion: Honesty. Fix: chips All / Checked / Unchecked with counts; default `all`; `aria-pressed` reflects selection.

2. **Raw run id on the row (Fit).** Where: problems table row. Sees: browser tooltip of the run id (`title={run.id}`). Criterion: Fit. Fix: remove `title={run.id}`; tooltip may use the display title if needed.

3. **Copy problem id in row actions (Fit).** Where: row action with Copy. Sees: copies the opaque run id. Criterion: Fit. Fix: remove that button. Keep Open; keep reload as refresh.

## Do not do

- Do not fabricate `lab_verify` UI when the API has no lab payload.
- Do not restyle the RLC answer into a hero.
