# Feedback 006 — Studio home + canvases cleared

Evaluator only. Live at 1440×900 after clearing sidebar preference.

Done:

- Studio home: eight cards (4 studios + 4 labs); preview images `naturalWidth` non-zero for all.
- Control (`tab=control`): crumb Studio / Control Studio; palette items named (Step, PID, …); one primary `Simulate` (`cs-btn-primary`).
- Digital (`tab=digital`): crumb Digital Studio; primary Simulate; Moore/Mealy tables present.
- Circuits (`tab=circuits`): Circuit sandbox, Simulate primary, part names Resistor…Ground.
- Diagrams (`tab=diagrams`): select labeled "Series RLC step" (not a raw id in the visible option text); Export SVG secondary; diagram canvas text includes Series RLC / Circuit.

## Scores

| Criterion | Score | Screen evidence |
|---|---|---|
| Portrayal | 8 | Control canvas shows Step→PID→motor→Scope; Simulate is the action. |
| Honesty | 8 | Diagram options show human titles; empty-state copy exists in source when no diagram runs. |
| Fit | 8 | Studio home separates Studios and Simulation laboratories; one filled Simulate per workspace. |
| Craft | 8 | Palette entries have names; previews load. |

Weighted: **8.0**. Cleared — no open defects for studio canvases.

## Checks that held

- Simulate is the sole primary in Control / Digital / Circuits.
- Diagram select visible label is a title.
- Studio home cards all have working preview images.

## Generator may touch

None for commit 3.
