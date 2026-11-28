# Feedback 008 — Learn (initial)

Evaluator only. Live Learn at 1440×900.

Done:

- Waited for curriculum (shimmer then content). Semester rail S1–S8; S5 selected with Now chip. Subject cards EEC-301… with "Your notes" / "Inferred syllabus" and topic counts.
- Opened EEC-301 — topic list with Done checkboxes, Notes/Practice/Labs available after load.

## Scores

| Criterion | Score | Screen evidence |
|---|---|---|
| Portrayal | 7 | Degree-by-semester grid; source tags Your notes vs Inferred syllabus. |
| Honesty | 8 | Inferred syllabus labeled; progress `0 / 12 topics`. |
| Fit | 8 | Notebook course list, not a marketing grid. |
| Craft | 5 | Selected semester tab accessible name concatenates to `S5Now` (S5 + Now with no separator). Long first-load shimmer is awkward but resolves. |

Weighted: **7.0**. Fail — open defect.

## Open defects

1. **Semester tab name S5Now (Craft).** Where: semester rail selected chip. Sees: accessibility name `S5Now`. Criterion: Craft. Fix: give each semester tab `aria-label={`Semester ${n}${n === current ? ", current" : ""}`}` so Now is visual-only or spaced.

## Do not do

Do not add Home-style Continue learning back onto Learn.
