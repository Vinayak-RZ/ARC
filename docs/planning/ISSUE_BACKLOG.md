# Future issue backlog

**Status:** Holding file. Not a commitment to file these now.  
**Date:** 2026-12-06  
**Product:** [`docs/PRD.md`](../PRD.md)

GitHub issues are opened only when the local app is the thing being improved. Desktop packaging, filesystem workspaces, and the agent platform wait until the studios are good enough to wrap.

## Open now

None of the studio issues below is open any more (checked 25 December 2026). Grouped studio issues [#72](https://github.com/Vinayak-RZ/ARC/issues/72) and [#73](https://github.com/Vinayak-RZ/ARC/issues/73) are closed too.

| Closed issue | What |
|-------|------|
| [#74](https://github.com/Vinayak-RZ/ARC/issues/74) | Signals. Build the studio from scratch. |
| [#75](https://github.com/Vinayak-RZ/ARC/issues/75) | Control Studio. UI, presentation, and how the screen is used. Keep the control behaviour. |
| [#76](https://github.com/Vinayak-RZ/ARC/issues/76) | Circuit Studio. UI, presentation, and how the screen is used. Keep place-and-wire. |

Other studios get their own issue when that studio is next. Do not group them. Unverified numbers stay `unchecked`.

## File later

Do not open these as a batch. File one when its dependency is actually in the codebase.

### Desktop and workspaces

| ID | Title | Priority | Depends on | File when |
|----|-------|----------|------------|-----------|
| ARC-001 | Desktop application for Windows and Linux | P0 later | Local app feels finished | The studios are worth packaging. Launch without a manual browser. Shut local services down cleanly. Ship ngspice with the app (BSD). Do not require a separate install or a manual PATH edit. |
| ARC-002 | Filesystem-backed workspaces | P0 later | ARC-001 | A workspace is a real directory the student picks, reopens, and can show in the file manager. External edits must not silently overwrite newer work. |
| ARC-003 | Workspace list, pin, rename, delete | P0 later | ARC-002, ARC-004 | Replaces the empty Workspaces page. Delete asks before removing the student’s files. |
| ARC-004 | Shared artifact schema | P0 later | — | Stable ids for problem, circuit, control diagram, digital system, simulation, note, and reference. Agents can read the metadata. |

### Problems and studios

| ID | Title | Priority | Depends on | File when |
|----|-------|----------|------------|-----------|
| ARC-005 | Problem page as a persistent workspace | P0 later | ARC-004 | Statement, steps, equations, diagrams, numbers, plots, and verification stay on the artifact. Explanations are not the result. |
| ARC-006 | Multiple attempts and stale results | P1 | ARC-005 | Old attempts remain. Changing an input marks old numbers stale. |
| ARC-007 | Link a problem to a Studio | P0 later | ARC-005, ARC-008 | Open a studio from a problem, pass parameters, and bring the simulation back. |
| ARC-008 | Studio save and reload into a workspace | P0 later | ARC-004 | Supported studios save into the workspace and reopen. Current presets keep working. |
| ARC-009 | Agent operations on studio artifacts | P0 later | ARC-008, ARC-018 | Inspect, edit parameters, change supported parts, simulate, read plots, save. Unsupported calls return an explicit error. |
| ARC-012 | Studio import and export | P1 | ARC-008 | Supported formats round-trip. Unsupported conversions say so. |

### Exploration, learn, labs

| ID | Title | Priority | Depends on | File when |
|----|-------|----------|------------|-----------|
| ARC-010 | Engineering exploration catalogue | P1 | A real reference demo | Demonstrations that are not a university lab. The product owner’s shared visualization is the first reference once the file is in the repo. Do not invent it. |
| ARC-011 | Reusable visualization parts | P1 | #74, #75, #76 | Plots, sliders, diagrams, and readouts that Learn, labs, and studios can share. Numbers come from the computation. |
| ARC-013 | Subject, chapter, and topic navigation | P1 | — | Replace the semester-only catalogue. Keep existing notes. The model is not IIT Roorkee. |
| ARC-025 | Revision graph (**shipped**, PR #87) | P1 | — (extends ARC-013) | A student studying a later subject sees what it builds on across earlier semesters as a navigable graph. Plan: [`REVISION_GRAPH_PLAN.md`](REVISION_GRAPH_PLAN.md). Curated edges, no generated content. |
| ARC-014 | Curated chapter explanations | P1 | ARC-013 | Equations, diagrams, references, and links to studios. No generated textbook and no quiz factory. |
| ARC-015 | Concept to interactive demo (**shipped** as the 44 lessons) | P1 | ARC-013, studios | A topic opens a demonstration. Parameters change the picture. It works with no agent. |
| ARC-016 | Laboratory catalogue | P1 | Studios | Experiments with diagrams, parameters, measurements, and a link to the concept. |
| ARC-017 | Exploration that is not a syllabus | P1 | ARC-010 | A student finds a demonstration without picking a university or a semester. |

### Agents, library, and the shell

| ID | Title | Priority | Depends on | File when |
|----|-------|----------|------------|-----------|
| ARC-018 | One operation set for every agent | P0 later | ARC-004 | Workspace, artifact, studio, simulation, verification, and file operations. External agents and a future in-app assistant call the same definitions. |
| ARC-019 | Workspace-scoped agent permissions | P0 later | ARC-001, ARC-018 | Read, write, simulate, and folder scope are visible. Destructive actions ask. |
| ARC-020 | In-app assistant | P1 | ARC-018 | Uses the shared operations. Does not call an `unchecked` number verified. |
| ARC-021 | Agent change history | P1 | ARC-018 | Tool runs, edits, simulations, and failures are visible. Prior states stay recoverable where versions exist. |
| ARC-022 | Engineering library | P2 | Workspaces | Saved references, notes, bookmarks, studio setups, and workflows. Not a generic file cabinet. |
| ARC-023 | Search across the workspace | P1 | Indexed resources | Problems, concepts, studios, and workspaces. The command palette finds pages, lessons, formulas and kinds of problem. Workspaces do not exist yet. |
| ARC-024 | Local data controls | P1 | ARC-002 | The student can see where data lives, back it up, and confirm before a wipe. |

## Order when these get filed

Studios first, one at a time (#74 Signals, #75 Control, #76 Circuit). Then artifacts (ARC-004) and the shared agent operations (ARC-018). Then workspace directories (ARC-002, ARC-003) and studio save (ARC-008). Desktop packaging (ARC-001) is after the local app is satisfying. The in-app assistant (ARC-020) is after ARC-018.

Do not file an issue only because another education product has the feature.
