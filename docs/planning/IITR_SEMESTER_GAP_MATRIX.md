# IITR semester × capability gap matrix

**Role:** Product bound analysis for AI-assisted UG EE learning against the IIT Roorkee NEP-style Learn rail.  
**Authority:** [`../curriculum-map.md`](../curriculum-map.md), [`../../src/electrical_engineer/learn/curriculum.yaml`](../../src/electrical_engineer/learn/curriculum.yaml), [`../ARCHITECTURE.md`](../ARCHITECTURE.md) §0, [`../WORKFLOWS.md`](../WORKFLOWS.md), [`../CANNOT_DO.md`](../CANNOT_DO.md).  
**Date:** 2026-11-28  
**Not:** eval gold design; not a promise to ship every `need` row in one graph.

## Legend

| Column | Meaning |
|--------|---------|
| **Subject** | Code + title from `curriculum.yaml` |
| **Pack** | Curriculum pack id (`null` = outside EE solver packs) |
| **Source** | `provided` (course HTML + topic recipes) or `inferred` (outline / units only) |
| **Solve** | Deterministic check depth: `strong` / `partial` / `thin` / `none` |
| **Explain** | Notes depth: `provided` / `mega-yaml` / `inferred` |
| **Compose** | Interactive authoring of the subject’s canonical artifact: `have` / `render-only` / `need` / `out` |
| **Recipes / engines** | Named YAML + providers that already bind |
| **Gap** | What students+agents still lack for learning along with AI |
| **Cannot-do** | Existing honest hole id, if any |

**Compose** is the critical column. Circuits already have a capped place-and-wire canvas (`graph.json`). Control has Control Studio (`control_diagram.json`). Most other subjects can only **render** figures from engines, not let the student/agent **author** the graph and bind a check.

Pattern to reuse for every `need`: typed JSON artifact → UI confirm/edit → library re-render → optional engine bind. Never LLM pixel schematics. Prefer capped studios over new chat-only verbs. New capability ids require a curriculum gap + [`CANNOT_DO.md`](../CANNOT_DO.md) close-out ([`ARCHITECTURE.md`](../ARCHITECTURE.md) §0.1).

Score keys for compose kinds: see [Composition-surface registry](#composition-surface-registry).

---

## Composition-surface registry

| Kind | Status | Artifact (proposed or as-built) | Packs | Capability path | Notes |
|------|--------|----------------------------------|-------|-----------------|-------|
| `circuit-graph` | **have** | `graph.json` → netlist | circuits, electronics (analog) | `lumped-circuit-sim`, `ingest-figure` | Capped 16 parts / 24 wires (CD-KICAD) |
| `control-block` | **have** | `control_diagram.json` | control | `lti-analysis`, `ingest-figure` | Control Studio + python-control |
| `fsm` | **need** | `fsm.json` (states, transitions, inputs/outputs) | electronics (digital), control (discrete) | reuse `algebraic-check` + `render-figure`; studio pattern like Control Studio — **no new ARCHITECTURE id until close-out** | State diagram + transition table; Sem 2 Digital |
| `truth-table` | **need** | `truth_table.json` | electronics | `algebraic-check` | Author table → check vs SOP/POS |
| `kmap` | **partial** | solver `kmap_minimize` + `kmap-minimization-study` | electronics | `algebraic-check` | Algebra exists; **no** interactive K-map UI |
| `timing-waveform` | **need** | `timing.json` (signals × time) | electronics, power_electronics | `render-figure`; PE may bind `converter-model` | Digital timing + rectifier/PWM waveforms |
| `signal-flow` | **need** | `signal_graph.json` (blocks / convolution operands) | signals | `signal-analysis`, `lti-analysis` | Convolution / LTI block compose beyond Control Studio |
| `phasor` | **render-only** | Visual Kit `waveform.phasor` | circuits, machines | `render-figure`, `machine-model` | Engine can draw; student cannot place vectors interactively |
| `machine-eq-circuit` | **need** | `machine_circuit.json` | machines | `machine-model` | Transformer / IM / sync equivalent circuit authoring |
| `power-oneline` | **render-only** | Visual Kit `power.oneline_bus` + study onelines | power | `power-network-study`, `render-figure` | Render + protection study diagrams; no capped edit/confirm studio |
| `bode-plant` | **have** | via Control Studio | control | `lti-analysis` | Covered |
| `converter-topology` | **need** | `converter_graph.json` (switch network) | power_electronics | `converter-model`; optional `lumped-circuit-sim` | Buck/boost/rectifier topology authoring |
| `smith-chart` | **need** | `smith.json` (Γ points, stubs) | em | `fields-analytic`, `render-figure` | TL stub matching Sem 3 |
| `ladder-logic` | **out** | — | control (PLC elective) | — | Live PLC = `CD-PLC`; study-only diagrams deferred |

---

## Semester 1

*(rows to follow)*

## Semester 2

*(rows to follow)*

## Semester 3

*(rows to follow)*

## Semester 4

*(rows to follow)*

## Semester 5

*(rows to follow)*

## Semester 6

*(rows to follow)*

## Semester 7

*(rows to follow)*

## Semester 8

*(rows to follow)*

## Ranked composition-surface backlog (follow-on implementation)

*(to follow after Sem 5–8 fill)*

---

## Sources in-repo

- [`../../src/electrical_engineer/learn/curriculum.yaml`](../../src/electrical_engineer/learn/curriculum.yaml) — semester subject list
- [`../../knowledge/courses/INDEX.yaml`](../../knowledge/courses/INDEX.yaml) — EEC-301, EEC-303, EET-123 HTML
- [`../WORKFLOWS.md`](../WORKFLOWS.md) — recipe catalog
- [`../../src/electrical_engineer/visual_kit/render.py`](../../src/electrical_engineer/visual_kit/render.py) — render-only Visual Kit kinds
- [`../ui-ia.md`](../ui-ia.md) — circuit confirm canvas bound
- [`../CANNOT_DO.md`](../CANNOT_DO.md) — honest holes
