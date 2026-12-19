# Revision graph: experience design

**Role:** How the revision map feels and behaves, so it is a tool people want to open and not a poster. Companion to §3 of [`REVISION_GRAPH_PLAN.md`](REVISION_GRAPH_PLAN.md). The visual rules, parts and spacing live in [`DESIGN.md`](../design/DESIGN.md) §6 ("Graphs and maps"); this file is about behaviour.
**Date:** 2026-12-19 (rewritten after seven rounds of owner feedback; the first draft planned cards, semesters, Solid or Shaky and a Weak spots list, all since dropped)
**Status:** shipped in PR #87.

## The one idea

A student opens the map for one of three reasons.

| They are | They want | The map answers with |
|---|---|---|
| Stuck on a topic | "What do I need to know first?" | Click the concept: the box shows its formulas, and the links trace what it builds on. "Revise what this needs" opens an ordered path |
| About to start a course | "What from before does this lean on?" | **Course lens**: that course's prerequisites, three steps deep |
| Curious or procrastinating | "How does it all connect?" | **Explore**: one calm board with a shared trunk on top and one box per area below |

The point of revision is the **formulas**, so every concept opens on its rendered formulas and key results.

## What the reader does

1. **Opens the map.** The camera frames the top of the board (Foundations and Core ideas). A one-time card explains it.
2. **Finds a concept.** By eye through the stripes and area boxes, with the "Jump to area" chips, with `/` search, or with the course lens.
3. **Clicks it.** The camera flies to it and a box opens beside it: formulas first, then Idea, Remember, Watch out, then actions. Links from the concept light up in cobalt and the rest of the board dims.
4. **Moves on.** Needs and Unlocks (folded in the box) jump to the next concept. Arrow keys do the same: up is a prerequisite, down is a dependant, left and right are neighbours.
5. **Goes back.** Closing the box, clicking empty board or pressing Esc flies back to where they were.
6. **Revises a path.** "Revise what this needs" lists the prerequisites earliest first. "Flip through" shows one concept at a time on a card. There are no ticks or scores.
7. **Reports a mistake.** "Suggest a change" in the box, or click a link and suggest a change to it. Saved on this device and by the API.

## Controls (plain words)

| Control | What it does |
|---|---|
| Search concepts (`/`) | Finds a concept and flies to it |
| All courses | Course lens: only that course's concepts and what they need |
| Show all links | Draws every link instead of the short local ones |
| Jump to area | Flies to an area's box and dims the rest; press again to clear |
| Full screen (`f`) | The board alone. Only the area chips remain, with Exit full screen at their right |
| Map or Outline | Outline is a list with the same data, and the default on a phone |
| `?` | Keyboard shortcuts |

## Behaviour rules

- **Quiet at rest.** Short same-area links only. Hover draws nothing and shows nothing.
- **Nothing on the board that is not data.** No text appears on the canvas except labels and captions.
- **Camera glides** and snaps instantly under reduced motion.
- **Same data everywhere.** Map, outline and Learn subject pages read one payload.
- **Stored on this device only:** the intro card dismissal, the semester you are in for the course lens, and feedback you send.

## Dropped, and why

| Dropped | Why |
|---|---|
| Solid, Shaky, Mastered, levels, Weak spots | Game mechanics. The owner wanted the look and feel only |
| Semester columns and subject cards | A formula does not belong to a semester |
| Dark board, warm paper board | Neither matched the product's cobalt and cool-grey design system |
| Curved links, hover-drawn links | Visual noise. Straight arrowed links, drawn only when asked |
| Side panel | Content appeared only after a click, far from the node |
| "Trace, hops, depth" controls | Jargon, and not needed once selection already traces |
| Physics layout | Random clumps. Replaced by the deterministic grouped layout |

## Fixing the data while using it

Unchanged: the owner navigates the running app and sends edge and formula corrections; they are applied to `revision_graph.yaml` in one commit. Every concept has at least one formula, enforced by validation.
