# UI revamp brief (Dec 2026)

Method: `.cursor/skills/product-thinking` (jobs, journeys, structure, heuristics) and `.cursor/skills/impeccable` (product register). Authority for scope: [`docs/PRD.md`](../PRD.md) §3 and §7, [`docs/product/IA.md`](../product/IA.md), [`docs/planning/ISSUE_BACKLOG.md`](../planning/ISSUE_BACKLOG.md), [`docs/design/DESIGN.md`](DESIGN.md).

## Facts

- Arc is a local-first EE workspace. Success is one path: understand, explore, solve, build, simulate, work with an agent, save, come back (PRD §7). Steps 1 to 5 exist; 6 to 8 do not.
- Home "is not a metrics dashboard and not a list of generic AI suggestions" (PRD §3.1).
- Workspaces, attachments, agent presence and global search are **not built**. The UI must not imply them.
- An unverified number is `unchecked`. The UI says Unchecked, or Verified for a checked result.
- Roadmap order: persistent artifacts and workspaces first, then agent operations, then an in-app assistant. The UI revamp leaves room for each without faking them.

## Judgement

- **Scene.** A student at a laptop in the evening with an assignment due, switching between light and dark. Restrained colour, cobalt as the only accent, calm and dense, like Linear or Hex.
- **Job on Home.** "When I open Arc, I want to either resume the thing I was doing or start a new problem in one move, so I can get to a trusted number fast." Everything else on Home is secondary.
- **Job on Studios.** "When I know what I want to build or study, I want to see what each studio does and open it, so I do not open three to find the right one."
- **Job on Settings.** "When a result says Unchecked, I want to see which engine is missing and how to fix it, so I can trust the next run." Agents setup is the second job.

## Decisions

| Surface | Before | After | Why |
|---|---|---|---|
| Home | Four identical action cards, a hidden Mode menu, a filler hero image | One composer (Solve is the only thing it does), example prompts under it, Continue working as the main list, a right rail with Studios and Verification readiness, subjects as a ranked list with workflow counts | One primary action. Removes the identical-card grid. Verification readiness is the product's differentiator and was buried in Settings. |
| Studios | Four equal cards plus a tile pile | Build studios as full-width rows with preview, what it simulates, and Open. Study sims grouped by domain | Scannable, comparable, and honest about the two kinds of studio. |
| Settings | Tabs inside a card, bare tables | Settings rows (label and description left, control right). Engines show what each unlocks and how to install. Appearance added. Destructive Clear samples confirms | Standard settings pattern. Closes the loop from "Unchecked" to the fix. |
| Shell, Learn, Problems, Library | Mixed | Same header, row, chip and empty-state vocabulary | One component vocabulary. |

## Not doing

Workspaces list, attachments, agent presence, in-app assistant, global search. They are not built, and the PRD says not to fake them.
