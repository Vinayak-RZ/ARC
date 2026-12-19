# Revision graph: experience design

**Role:** How the revision map should feel and behave, so it is a tool people want to open and not a poster. Companion to §3 of [`REVISION_GRAPH_PLAN.md`](REVISION_GRAPH_PLAN.md). Visual language follows [`DESIGN.md`](../design/DESIGN.md) §6.
**Date:** 2026-12-19
**Build order (owner, 2026-12-19):** design the experience, build the map and fill the data, then the owner corrects edges **inside the running app**. So there is no separate edge review. The first version must make editing and flagging an edge easy (see "Fixing the data while using it").

## The one idea

A student opens the map for one of three reasons. Everything is designed around them.

| They are | They want | The map answers with |
|---|---|---|
| Stuck on a topic | "What do I need to know first?" | **Rescue path**: an ordered, checkable list, earliest first |
| About to start a course | "What from before does this lean on?" | **Course lens**: that course's prerequisites, ranked by how shaky they are |
| Just curious or procrastinating | "How does it all connect?" | **Explore**: a map that is pleasant to move around |

The graph is the way in. The Rescue path is what they leave with.

## Ten interactions, in priority order

1. **Click to trace, with flow.** Selecting a concept lights its prerequisites and dependants. A soft pulse runs along the lit edges toward the selection (prerequisites) or away from it (unlocks), once, 600 ms. The rest dims to 25 percent. Reduced motion: no pulse, same dimming.
2. **Rescue path.** A button on any concept: "Revise what this needs". It opens a bottom tray with the ordered list, each row tickable. Ticking marks that concept Solid for you. A line at the top shows "5 concepts, about 12 min" (word count of the notes at reading speed). The next unticked concept is always open in the panel.
3. **Solid and Shaky.** One keystroke or click per concept. Shaky nodes get an amber dot. This moves from P1 to P0 because it turns the map from a poster into a personal tool. Stored on this device only.
4. **Fix first.** A small card, "Weak spots": the Shaky concepts ranked by how many later concepts depend on them. "Laplace transform is shaky and 14 later concepts need it". Click to open the Rescue path for it. This is the feature a student will remember.
5. **Course lens.** Choose a course (from the Learn subject page or a picker) and the map shows only what it needs, three hops deep, with the course's own concepts on the right. This is also what "What this builds on" opens.
6. **Semantic zoom.** Zoom out and the concepts fold into one card per subject, zoom in and they unfold in place. No mode button to find. The Overview and Detail levels in the plan become two ends of one gesture, with a small "Subjects | Concepts" toggle as the keyboard route.
7. **Your semester.** A slider or chips: "I am in Sem 5". Concepts from semesters you have not reached fade, so the map shows your own past, not the whole degree.
8. **Quick revise cards.** In the Rescue path, "Flip through" shows each note one section at a time (Idea, Remember, Watch out, Needed later for) on a single card with Next. 20 seconds per concept.
9. **Jump to practice.** From a concept: Open notes, Open in a Studio, Open reference table, Try a problem. Only the links that exist.
10. **Search and keys.** `/` search, arrows follow edges (left = prerequisite, right = unlocks), Enter opens, `s` toggles Shaky, `r` starts a Rescue path, `?` shows the keys, Esc clears.

## What it should look like

- **Calm by default.** Lanes are faint horizontal bands, semesters are faint columns. Edges are hairlines until selected. Nothing animates at rest. It should look like a tidy diagram, not a network hairball.
- **Cards, not circles.** Concept nodes are small cards with the title and a lane dot. The selected one is cobalt. Dashed edges mean "helps", solid mean "needs".
- **Edge labels on demand.** Hovering or selecting an edge shows its one-sentence reason. This is the part that teaches, so it must be easy to reach.
- **Camera glides.** Selecting a concept eases the viewport to frame it and its trace (300 ms). Instant under reduced motion.
- **Small delights, kept honest.** A tick animates when you mark Solid. When a Rescue path is fully ticked the tray says "Ready for Laplace-based Control topics" and the node turns solid. When every prerequisite of a course is Solid the course card gets a quiet "Ready" badge. No confetti, no streaks, no points.
- **Phone.** The canvas is replaced by the outline list, with a bottom sheet for the panel and the Rescue path. Same data, same actions.
- **Light and dark.** Uses the existing tokens only. The only new colour decision is the Shaky amber, which already exists as the warning token.

## Screen anatomy (desktop)

```
Learn  [Semesters] [Revision map]
+---------------------------------------------+------------------+
| [/ Search]  Trace: Needs|Unlocks|Both  Depth |  Concept panel   |
| I am in: [Sem 5 v]   [Subjects|Concepts]    |  title, taught in|
|                                             |  note (80-200 w) |
|   lanes x semesters canvas                  |  Needs / Unlocks |
|                                             |  [Revise what    |
|                                             |   this needs]    |
|  [Weak spots card, bottom left]             |  links, Shaky    |
+---------------------------------------------+------------------+
| Rescue path tray (opens on demand, 5 concepts, ~12 min)        |
+----------------------------------------------------------------+
```

## Fixing the data while using it (owner workflow)

The owner will correct edges while navigating, so the first build includes a small **Suggest a change** control on every edge and concept, visible always in the owner's build and behind a setting for others.

- On an edge: Wrong, Wrong direction, Should be "helps", Reason is off, Remove.
- On a concept: Wrong semester, Wrong subject, Note needs work, Remove.
- On empty canvas: Add a missing prerequisite (pick two concepts, pick kind, one sentence).

Each suggestion is appended to a local `revision_feedback.jsonl` file with a timestamp and the concept ids. The owner then tells me "apply the feedback" and I update `revision_graph.yaml` and the notes in one commit. Nothing edits the curated data silently. This is the same file P2's "student-added edges" will later reuse.

## Technical shape (changes to the plan)

- **React Flow** stays, with fixed positions from semester and lane. Semantic zoom is a zoom-threshold switch between subject nodes and concept nodes, both from the same data.
- **Trace, depth and path** are pure functions in `ui/src/revision/graph.js` with unit tests, so the interactions are easy to change.
- **Confidence and feedback** live in `localStorage` (`arc.revision.confidence`) and the server file respectively. No account.
- **Performance:** about 60 nodes and 100 edges. Nothing needs virtualisation.
- **Accessibility:** the outline view carries the same actions. The canvas is `aria-hidden` for assistive tech with a skip link to the outline, to avoid a half-working graph for screen readers.

## Changes to the plan

| Plan item | Change |
|---|---|
| P1 #8 "My confidence" | Moves to P0 |
| P1 #9 "Revision path" | Moves to P0 and becomes the **Rescue path** (tray, ticks, time estimate, flip-through cards) |
| New P0 | **Weak spots** card, **Course lens**, **semantic zoom**, **your semester** |
| New P0 | **Suggest a change** control and `revision_feedback.jsonl`, for the owner's in-app review |
| Commit 2 to 5 (intake and edge review) | Edge review becomes in-app. Seed data is drafted from [`REVISION_GRAPH_OUTLINES.md`](REVISION_GRAPH_OUTLINES.md) as it stands |
| §9 matrix | Adds commits for the Rescue tray, Weak spots, and the feedback control. The matrix is re-cut when you approve |

## Still open

1. **Name.** "Revision map" is plain and clear. Alternatives: "Prerequisite map", "Knowledge map". Recommendation: keep Revision map.
2. **Time estimate.** About 12 min per path is computed from note length, not from how long you actually take. Fine for a guide. Say if you would rather omit it.
3. **Fun beyond this.** A once-a-day "Revise one" card on Home, picking your shakiest concept, is tempting but not in this plan. It is a one-day add after the map exists.
