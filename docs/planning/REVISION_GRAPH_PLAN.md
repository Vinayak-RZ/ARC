# Revision Graph — Lite execution plan

> Nawab **lite** profile. Issue: filed from this plan (see [`ISSUE_BACKLOG.md`](ISSUE_BACKLOG.md)).
> Authority: [`docs/PRD.md`](../PRD.md) §3 and §7, [`docs/design/DESIGN.md`](../design/DESIGN.md) (Product surfaces), [`docs/product/IA.md`](../product/IA.md), [`docs/curriculum-map.md`](../curriculum-map.md).
> Status: **shipped** in PR #87, and changed a lot since. How it looks today: [`../design/DESIGN.md`](../design/DESIGN.md) §6. What follows is the plan as it was written. Decisions from the owner are recorded at the bottom.

---

## §0 Plan metadata

| Field | Value |
|-------|-------|
| **Profile** | lite |
| **Mode** | feature (new Learn surface plus a curated data file) |
| **Stack** | React 18 + Vite + zustand + plain CSS tokens (`ui/`), `@xyflow/react` (already a dependency); FastAPI + YAML under `src/electrical_engineer/learn/` |
| **Base branch** | `main` |
| **Feature branch** | `feat/revision-graph` |
| **User commit budget** | not set. §9 assumes 11 (rows 2 to 5 are data, review gates by the owner) |
| **Delivery** | this file, then a GitHub issue |
| **Supersedes** | none. Extends ARC-013 (subject, chapter, topic navigation) |
| **Authority docs** | PRD, DESIGN.md, curriculum-map.md, `learn/curriculum.yaml` |

---

## §1 North star & scope boundary

### The problem

Later subjects quietly depend on earlier ones. Control Systems needs the Laplace transform from Signals and Systems. Power Systems-II needs per-unit and line models from Power Systems-I. Machines need phasors and three-phase from Network Theory. A student studying one subject hits a gap, has no idea which earlier chapter closes it, and has no map of what else it connects to. Arc's Learn page lists subjects by semester. It shows no dependencies, and it has no concept-level data at all (every subject has an empty `topics` list in `curriculum.yaml`).

### Objective

A student opens a concept they are studying, sees what it is built on across all earlier semesters as a graph they can pan and walk, and jumps straight to the material that closes the gap. The same graph shows what a concept unlocks later, so it also works as a map of the degree.

### The idea in one picture

```
            Sem 1        Sem 2          Sem 3         Sem 4          Sem 5
 Maths      Complex  ->  ODEs
                          \
 Signals                   Laplace  ---------------->  Transfer fn -> Stability
                          /                  \           (EEC-204)
 Circuits   KVL/KCL -> Phasors -> Transients -+
                                              \
 Machines                                      Three-phase -> Transformer eq. ckt
 Power                                                        Per-unit -> Load flow -> Stability (EEC-301)
```

Columns are semesters. Rows are lanes (domains). An arrow reads "you need this first".

### Deliverables

**P0 (first useful version)**

1. **Curated concept graph data.** One YAML file of concepts and edges for IIT Roorkee EE, semesters 1 to 5 (the current learner is in Sem 5), plus one short markdown revision note per concept. About 60 to 80 concepts. Every edge carries a one-sentence reason. The owner has final say on every edge and note. See §2.
2. **Revision map view.** A pannable, zoomable graph inside Learn. Columns by semester, lanes by domain, deterministic layout (no physics, no hairball). Two zoom levels: subject overview and concept detail. See §3.
3. **Trace.** Select any concept and the graph highlights what it needs (ancestors) and what it unlocks (descendants). Depth control: 1 hop, 2 hops, all. Everything else dims.
4. **Concept panel with a short revision note.** Selecting a concept opens a side panel: a short revision note (key idea, the formula or rule, the usual trap, and when later subjects need it), where it is taught and used, and links to material that already exists (Learn notes, a Studio, a Reference table, a worked example). No link is shown unless the target exists.
5. **Outline view.** The same graph as a keyboard-friendly nested list. It is the phone layout and the accessible alternative. See §3.
6. **Deep links.** `?view=learn&tab=revision&focus=<concept>`. A "What this builds on" button on every subject page opens the map focused on that subject.
7. **Validation.** A test that fails on a cycle, a missing subject, a backward edge, or a missing summary.

**P1**

8. **My confidence.** Mark a concept Solid or Shaky. Stored locally. Shaky concepts get a marker on the map.
9. **Revision path.** For a target concept, an ordered list of everything it needs, earliest first, filtered to Shaky. One button steps through it.
10. **Entry from elsewhere.** A problem tagged Control shows "Revise Laplace transform" when the run's subject maps to a concept.

**P2**

11. Student-added edges and concepts (local).
12. An agent can propose edges through MCP. A human confirms before anything is saved.
13. Other institutes, once `curriculum.yaml` has more than IIT Roorkee (ARC-013).

### Non-goals

- Not a flashcard or spaced-repetition system. Confidence is a marker, not a schedule (revisit in P2).
- Not generated by a language model. Edges are curated and reviewed. Arc never says an edge is "verified"; it says "curated".
- Not a chat or an assistant. Works with no agent connected.
- Not a textbook. A revision note is a page of recall (about 80 to 200 words), not a lesson. Longer explanation stays in the course notes it links to.
- No social features, no sharing, no accounts.
- Not a replacement for the Learn subject list. It is a second way in.

### Priority

| Priority | Items |
|----------|-------|
| **P0** | Data file and validation, API, map with trace, concept panel, outline view, deep links |
| **P1** | Confidence, revision path, entry from Problems |
| **P2** | Local edits, agent proposals, other institutes |

---

## §2 Architecture

### Data (the real work)

File: `src/electrical_engineer/learn/revision_graph.yaml`, next to `curriculum.yaml`.

```yaml
version: 1
basis: IIT Roorkee B.Tech. EE (NEP), semesters 1-5
concepts:
  - id: laplace-transform
    title: Laplace transform
    subject: EEC-104          # must exist in curriculum.yaml, gives the semester
    lane: signals             # maths | circuits | signals | electronics | control | machines | power | power-electronics | measurements
    summary: "Turns a differential equation into algebra in s. Poles are the natural modes."   # <= 160 chars, shown on hover and in the outline
    note: revision/laplace-transform.md   # the short revision note (markdown + KaTeX)
    links:
      notes: { course: EEC-104 }            # optional, only if notes exist
      studio: { tab: signals, view: laplace }  # optional, must be a real studio and view
      reference: [ ]                         # optional record ids
edges:
  - from: laplace-transform
    to: transfer-function
    kind: needs               # needs (hard prerequisite) | helps (useful, not required)
    why: "A transfer function is a ratio of Laplace transforms with zero initial conditions."
```

Revision notes live in `src/electrical_engineer/learn/revision/<concept-id>.md`. Each follows one template: **Idea** (2 to 3 sentences), **Remember** (the formula or rule), **Watch out** (the usual mistake), **Needed later for** (names of downstream concepts, generated from the edges, not typed). Math is KaTeX, the renderer Signals Studio already uses.

Rules enforced by a test (`tests/unit/test_revision_graph.py`):

- ids unique; every `subject` exists in `curriculum.yaml`; every `studio` target exists in the studio catalog.
- The graph is acyclic. An edge never goes from a later semester to an earlier one (same semester is allowed).
- Every concept has a summary of 160 characters or fewer, and a note file of 40 to 250 words with the template headings. Every edge has a `why`.
- No dangling edge endpoints. No concept with neither an in-edge nor an out-edge (an island is a data error).

Illustrative seed edges (to be reviewed, not authoritative):

| From (taught in) | To (needed in) | Kind |
|---|---|---|
| Complex numbers (Math) | Phasors (EEC-102) | needs |
| ODEs, first and second order (Math-II) | Transients, RLC (EEC-201) | needs |
| Laplace transform (EEC-104) | Transfer function (EEC-204) | needs |
| Transfer function (EEC-204) | Stability, Routh, Bode, root locus (EEC-204) | needs |
| Fourier series and transform (EEC-104) | Modulation (ECC-201) | needs |
| KVL, KCL, Thevenin (EEC-102) | Network theorems (EEC-201) | needs |
| Phasors and three-phase (EEC-201) | Transformer equivalent circuit (EEC-206) | needs |
| Three-phase power (EEC-201) | Per-unit system (EEC-208) | needs |
| Per-unit, line models (EEC-208) | Load flow and faults (EEC-301) | needs |
| Synchronous machine (EEC-206) | Stability, swing equation (EEC-301) | needs |
| Diodes (ECE-101) | Rectifiers (EEC-303) | needs |
| Feedback and PID (EEC-204) | Controller design (EET-I) | needs |

### API

`GET /api/learn/revision-graph` returns `{ basis, lanes, subjects: [{code, title, semester}], concepts: [...], edges: [...] }` (summaries only). `GET /api/learn/revision-graph/notes/{id}` returns one note's markdown, loaded when a concept is selected. Semesters are derived from the subject, never stored twice. Read-only in P0. P1 confidence is client-side (`localStorage`, key `arc-revision-v1`) until the persistence layer in the PRD exists.

### UI structure

```
ui/src/pages/RevisionPage.jsx           route body, state: focus, depth, mode, filters
ui/src/revision/RevisionGraph.jsx       @xyflow/react canvas, custom nodes, fixed layout
ui/src/revision/layout.js               pure: semester -> x, lane -> y, collision spacing
ui/src/revision/trace.js                pure: ancestors, descendants, depth, topological path
ui/src/revision/ConceptPanel.jsx        side panel
ui/src/revision/RevisionOutline.jsx     nested list, same data, phone and keyboard
ui/src/hooks/useRevisionGraph.js        fetch and cache
```

`layout.js` and `trace.js` are pure functions, so they get plain unit tests without a browser.

> **Experience update (2026-12-19):** how the map feels and what it does is specified in [`REVISION_GRAPH_EXPERIENCE.md`](REVISION_GRAPH_EXPERIENCE.md). It moves confidence marking and a Rescue path into P0, adds Weak spots, Course lens and semantic zoom, and replaces the separate edge review with in-app review. Where this file and that one differ, that one is newer.

### Where it lives in the product

Recommended: a **Revision map** tab inside Learn, next to the semester list, with its own URL. It is a way to study, so it belongs with Learn, and it keeps the nav rail at five items. Every subject page gets a "What this builds on" button. If you would rather have a standalone nav item, only the route and one rail icon change (see Open questions).

---

## §3 Design

Follows [`DESIGN.md`](../design/DESIGN.md) §6 (Product surfaces). No new tokens.

### Layout

- **Columns are semesters** (Sem 1 to Sem 5, then later when data exists). Time reads left to right, so "earlier knowledge" is literally to the left.
- **Rows are lanes**, one per domain, each with a small colored dot (reuse the subject dot colors from Problems) and a label at the left edge.
- Positions are computed, not simulated. The same data always draws the same picture. Concepts in one cell stack with fixed spacing.
- A faint column header per semester shows the semester number and the course codes in it.

### Two zoom levels

| Level | Shows | When |
|---|---|---|
| **Overview** | One node per subject. An edge is drawn if any concept edge links two subjects, and its thickness is the count. | Default, with nothing focused |
| **Detail** | Concept nodes. Selecting a subject in Overview expands it into its concepts, and connected concepts in other subjects appear around it. | After a click, a search hit, or a deep link |

### Nodes and edges

- Concept node: 10px-radius card, 13px title, a lane dot, and a mono tag like `Sem 2 · EEC-104`. A Shaky marker (amber dot) in P1.
- `needs` edge: solid 1.5px hairline. `helps` edge: dashed.
- Selected node: cobalt border. Its ancestors and descendants stay at full opacity with cobalt edges. Everything else drops to 25 percent. Reduced motion removes the dim transition.
- Hover shows the edge's `why` sentence in a small popover.

### Interaction

| Action | Result |
|---|---|
| Click a node | Select it, open the panel, trace |
| Segmented control **Needs / Unlocks / Both** | Choose which direction to highlight |
| Depth 1, 2, All | Limit the trace |
| `/` | Focus search over concept titles |
| Arrow keys | Move the selection along edges (left goes to a prerequisite, right goes to what it unlocks) |
| Fit button, minimap, scroll to zoom | Standard canvas controls (xyflow) |
| Lane and semester filters | Hide lanes you do not care about |

### Concept panel

Title, lane and "Taught in EEC-104 (Sem 2)", the revision note rendered in full, **Needs** list and **Unlocks** list (each row is a link that moves the selection and shows its `why`), then actions. An action appears only if its target exists: **Open notes**, **Open in Signals Studio (Laplace)**, **Open reference**, **Try an example**.

### Outline view

The same graph as an indented list grouped by semester, with Needs and Unlocks expandable under each concept. It has the same search and the same panel. It is the layout below 900px, and a toggle on desktop. The canvas is not usable on a phone, and a canvas alone is not accessible, so the outline is part of P0, not an extra.

### Empty and error states

- Concept has a note but no links: the note shows, with no dead buttons.
- Concept with no prerequisites: "A starting point. Nothing earlier is needed."
- Data fails to load: the standard error state with Retry.

---

## §9 Commit matrix

User budget wins. One row is one commit.

| # | Commit | Contents | Gate |
|---|--------|----------|------|
| 1 | `docs(planning): revision graph plan` | this file, backlog row | review |
| 2 | `docs(learn): intake of course outlines` | the owner's materials, a one-page topic outline per course, written down so edges are traceable | owner review |
| 3 | `feat(learn): revision graph schema, loader and validation` | schema, loader, `test_revision_graph.py` with a tiny fixture | `uv run pytest tests/unit/test_revision_graph.py` |
| 4 | `feat(learn): revision graph seed, Sem 1 to 3` | concepts, edges, notes for the foundation semesters | validation test, owner review |
| 5 | `feat(learn): revision graph seed, Sem 4 to 5` | concepts, edges, notes for the later semesters | validation test, owner review |
| 6 | `feat(ui-server): revision graph and notes endpoints` | `GET /api/learn/revision-graph`, response test | `uv run pytest tests/unit -k revision` |
| 7 | `feat(ui): layout and trace helpers` | `layout.js`, `trace.js`, unit tests | `npm test` in `ui` |
| 8 | `feat(ui): revision map canvas and concept panel` | graph, nodes, panel with rendered note, Learn tab, deep links | `npm run build`, manual pass |
| 9 | `feat(ui): outline view and phone layout` | list view, keyboard, 3 viewport sizes | `ui-polish` spec |
| 10 | `feat(ui): "What this builds on" on subject pages` | button and focus link | e2e |
| 11 | `test(e2e): revision graph` | focus, trace, search, outline, phone | `npx playwright test revision` |

P1 (confidence, revision path, entry from Problems) is a second batch of about 3 commits.

---

## §16 Exit criteria

### P0

- [ ] `revision_graph.yaml` passes the validation test, with at least 60 concepts, every edge reasoned, and a note per concept.
- [ ] Opening Learn, then Revision map, shows Sem 1 to 5 in columns with lanes, and nothing overlaps at 1280x800 and 1440x900.
- [ ] Selecting "Laplace transform" highlights Transfer function and Stability downstream and Complex numbers and ODEs upstream, dims the rest, and the panel shows the reasons.
- [ ] Every concept shows a revision note. Every action button in the panel opens something that exists. A concept with no links shows none.
- [ ] The owner has reviewed and approved every edge and note for Sem 1 to 5.
- [ ] The outline view reaches every concept and edge with the keyboard alone.
- [ ] Phone width shows the outline, not the canvas, with no horizontal scroll.
- [ ] Light and dark pass the existing axe check. Control radius, height and spacing use the shared tokens.
- [ ] The page works with no agent connected and makes no network call except the one endpoint.

### P1

- [ ] Shaky and Solid persist across reloads and show on the map.
- [ ] "Revise path" lists a target's prerequisites in an order where nothing appears before what it needs.

---

## §18 Risks and execution protocol

| Risk | Mitigation |
|------|-----------|
| **The graph is only as good as its edges.** A wrong prerequisite misleads a student. | Every edge has a visible `why`. The seed is reviewed by the owner before merge. Edges are curated and labelled as such, never "verified". |
| **Authoring cost dominates.** 60 to 80 concepts with reasons is a day of careful work, not a coding task. | Draft from the course outlines and notes already in the repo, then review in a table before writing YAML. Ship Sem 1 to 5 first. The owner supplies course materials and reviews each semester's seed before the next starts. Notes are a second cost on top of edges, so they are written per semester, not all at the end. |
| **Hairball.** A dense graph is unreadable. | Fixed semester-by-lane layout, two zoom levels, trace dimming, depth limit. No force layout. |
| **Syllabus differs by institute.** | `basis` is stored in the file and shown on the page. Other institutes are P2 and wait on ARC-013. |
| **Canvas is poor on a phone and for keyboard users.** | Outline view is P0. |

```text
1. Ponytail on every edit
2. Each §9 row: implement, gate, commit. No Co-Authored-By trailer.
3. Verify §16 P0
```

---

## Decisions (owner, answered)

1. **Placement:** a **Revision map** tab inside Learn, plus "What this builds on" on subject pages. Not a nav item.
2. **Granularity:** concepts inside subjects, at two zoom levels (subject overview, concept detail).
3. **Seed data:** the owner has final say on every edge and note. The owner will provide course materials for some semesters. I read the top-level topics only, to understand what each course covers, then draft edges and notes for the owner to correct. The materials are intake (commit 2), not product content.
4. **Concept content:** **short revision notes**, not one line. About 80 to 200 words in a fixed template (see §2).

## Still open

5. **Confidence marking** (Solid and Shaky): planned as P1. Say if it should be in the first version.
6. **Seed scope:** IIT Roorkee Sem 1 to 5 as planned. Sem 6 to 8 are electives with no fixed content, so they wait.
7. **Materials:** which semesters will you share first, and in what form (PDF syllabus, the course HTML notes already in `learn/courses`, or your own lists)? Notes for a semester start only after its outline is in.

## Approval

**Profile:** lite. Approve to begin commit 2 (commit 1 is this document). Commit 2 waits on the owner's materials.
