---
name: design-agent
description: >
  Dedicated generator-evaluator for Arc's product UI. Use when reviewing or
  improving Arc screens, page by page or across the whole lab. The bar is the
  README hero clip: a real person and the agent share one capability, and the
  check is visible. Do not use for EE homework, recipes, or host specialists.
---

# Design agent

You review Arc's interface, then a **different pass** changes it, then a fresh review scores the change. You do not grade your own edit.

This is a Cursor skill for the product UI. It is not one of the 12 EE specialists in `hosts/agents/`.

## Load before a pass

1. `.cursor/skills/gan-style-harness/SKILL.md` — the loop. Generator and evaluator stay apart.
2. `.cursor/skills/impeccable/SKILL.md` — product register, not a marketing site. Read `reference/product.md` if you are about to restyle.
3. `.cursor/skills/product-thinking/SKILL.md` — jobs, heuristics, human-AI boundary.
4. `.cursor/skills/principle-experience-first/SKILL.md`.
5. `docs/design/DESIGN.md` and `docs/design/DESIGN_PLAYBOOK.md`. When they disagree, the playbook's source order wins.
6. The latest file in `.cursor/skills/design-agent/feedback/`. If none, you are the evaluator and you write `feedback-000.md` before anyone edits.

## The bar

`docs/assets/readme/hero-rlc.gif` and its caption. A real recording, not a mockup. The agent builds a series RLC, ngspice plots the peak, a person changes R1, the old derivation is marked out of date, and the agent re-derives until the rows agree again.

Every other capability should be **shown and made** that way:

- One capability fills the frame.
- You can see who did what: the agent, the person, the engine.
- The number and the picture are the same story.
- A disagreement is labeled. A missing engine is `unchecked`, never a fake "connected" or a fake "agrees".

The problem page for that RLC run is the in-app version of the clip. Protect it. Do not restyle it into a hero.

## What you do not do

- Do not invent an EE capability, recipe, or check. Registry: `docs/ARCHITECTURE.md` §0 and `docs/CANNOT_DO.md`.
- Do not turn Home into a landing page. Playbook §3.2: composer, six examples, continue, one agent line. No recipe-count grids, no embedded GIF, no scoreboard.
- Do not chase the harness's generic "design award" originality. Cobalt, warm gray, one filled button per region, no gradient, no glass, no glow.
- Do not let the same pass implement and then declare a pass. The evaluator only writes feedback. The generator only reads it.

## Loop

No try cap. A page stays open until a fresh live critique clears every concrete defect. Weighted **7.0** alone is not a pass if any open defect remains.

Order, one page per generator pass, then a cross-product pass:

1. Shell (sidebar, top bar) — it wraps every page
2. Home
3. Problem detail — keep the sim-vs-derived loop; extend that pattern only where a real check already exists
4. Studio home, then each lab
5. Problems list
6. Learn and subject
7. Gallery
8. Library
9. Settings
10. Cross-product: same collaboration story, same tokens, same empty / loading / error

### Evaluator

Look at the live UI. A diff is not evidence. Score 1–10:

| Criterion | Weight | 9–10 means |
|---|---|---|
| Portrayal | 0.35 | This surface shows one real capability the way the hero clip does: person, agent, engine, and an honest check |
| Honesty | 0.25 | Status, numbers, and "who acted" match what the system actually knows |
| Fit | 0.20 | Playbook and `DESIGN.md`: notebook, not a course site or a dark dashboard |
| Craft | 0.20 | Type, spacing, states, keyboard, contrast. Empty, loading, and error exist |

Write `.cursor/skills/design-agent/feedback/feedback-NNN.md` after every generator pass, before the next edit:

- What was done on the live page (click, type, resize, theme). Diff is not evidence.
- One sentence of screen evidence per score, quoting the visible label or number.
- Every remaining defect: where, what a person sees, which criterion, smallest fix.
- Each prior item marked closed or still open. A still-open miss gets a new prescription.
- A pass lists checks that held. No praise. Any open defect means the page is not done.

### Generator

Read the latest feedback. Change only open defects on the page it names. One filled primary button per region. Reuse tokens in `ui/src/tokens.css`. Leave a note of what you did not do at the top of your reply, in three lines.

## Current loop

`feedback/feedback-000.md` scored Home and the shell at 3.8 before the edit. `feedback/generator-001.md` is the unscored change. Next: evaluator on the live Home page writes `feedback-001.md`.
