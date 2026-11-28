# Feedback 010 — Gallery + Library (initial)

Evaluator only.

Done:

- Gallery: 13 cards; opened first lightbox — figure image present, "Engine-bound figure", Try this as a problem, Close.
- Library Reference tab: domain chips load. Search form present. Source shows `row.id` in hit hints (code). Empty search results render a blank list with no message.

## Scores

| Criterion | Score | Screen evidence |
|---|---|---|
| Portrayal | 8 | Gallery captions are engine figures; lightbox opens. |
| Honesty | 6 | Reference hits would show opaque ids next to domain (playbook: no raw ids on the user surface). |
| Fit | 7 | Gallery matches playbook. Library search empty state missing. |
| Craft | 5 | After a search with zero hits, the results list stays blank with no empty copy. |

Weighted: **6.55**. Fail.

## Open defects (Library Reference tab)

1. **No empty search message (Craft).** Where: Reference results list. Sees: nothing when query matches zero records. Fix: when `results` was searched and length is 0, show a hint "No references match that search."

2. **Raw id on hit rows (Fit).** Where: each `library-ref-hit` hint line `{domain} · {id}`. Fix: show domain (and pack label) only; keep id inside the detail article for agents if needed, or behind a Diagnostics-style line.

## Gallery

No open defects from the live pass.
