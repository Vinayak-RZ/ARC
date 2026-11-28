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

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| PHI-101 Physics-I | em | inferred | thin | inferred | render-only | `solve-em-problem`, `explain-em`; units electrostatics/magnetostatics; `capacitance-geometry-study` | Vector/EM unit notes thin; no interactive field/diagram compose | `CD-EM-HFSS` |
| EEC-102 Basic Electrical Science | circuits | inferred | **strong** | mega-yaml | **have** (`circuit-graph`) | `solve-circuit-problem`, `simulate-circuit`, Thevenin/resonance/two-port studies; ngspice | Learn rail still `inferred` (no provided notes); deepen Sem 1 topic → recipe links | — |
| Mathematics I | maths | inferred | partial | mega-yaml | out (symbolic, not a studio) | `solve-maths-for-ee`, `explain-maths-for-ee`; Laplace/Fourier units | CAS depth limited | `CD-MATHS-CAS`, `CD-LAPLACE-IMPROPER` |
| ECE-101 Fundamentals of Electronics | electronics | inferred | partial | mega-yaml | need (`circuit-graph` for analog; **no** device-bias canvas beyond RLC allowlist) | `bjt-bias-study`, `opamp-amplifier-study`, `solve-electronics-problem` | Device schematic beyond RLC palette; notes inferred | `CD-ELEC-PDK`, `CD-TAPEOUT` |

**Sem 1 AI-learning takeaway:** Circuits composition is the model. Electronics needs the same pattern for bias/op-amp nets once the palette grows; Physics/Maths stay check + notes, not studios.

---

## Semester 2

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| EEC-104 Signals and Systems | signals | inferred | partial | mega-yaml | **need** (`signal-flow`) | `fourier-series-study`, `convolution-study`, `dft-spectrum-study`, `sampling-aliasing-study`, `laplace-inverse-study`, `solve-signals-problem` | No interactive convolution / signal-flow authoring; units_from pack only | `CD-SIGNALS-MATLAB` |
| ECE-103 Digital Electronics | electronics | inferred | partial | mega-yaml | **need** (`fsm`, `truth-table`, `kmap` UI, `timing-waveform`) | `kmap-minimization-study` (solver only); `solve-electronics-problem` | **Highest Sem 2 compose gap:** FSM studio + truth table + timing; sequential unit `11-sequential-logic-fsm` has no artifact bind | `CD-KMAP-GT6` |
| Mathematics II | maths | inferred | thin–partial | mega-yaml | out | maths solve/explain; z-transform / probability units | Numeric methods / RV depth thin | `CD-MATHS-CAS` |

**Sem 2 AI-learning takeaway:** Digital FSM composition is the next Control-Studio-class surface. Signals need a lighter graph for convolution/sampling before Sem 6 DSP.

---

## Semester 3

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| EEC-201 Network Theory | circuits | inferred | **strong** | mega-yaml | **have** | `resonance-study`, `two-port-study`, simulate/solve circuits; topic_recipes wired | Three-phase / graph-theory visuals thin; notes inferred | — |
| EEC-202 Electrical and Electronic Measurements | measurements | inferred | partial | mega-yaml | need (instrument / bridge diagram) | `bridge-balance-study`, `meter-range-extension-study`, `solve-measurements-problem` | No bridge/schematic compose; no live bench | `CD-MEAS-BENCH` |
| Electromagnetic Fields | em | inferred | partial | mega-yaml | **need** (`smith-chart`); TL render thin | `line-parameters-study`, `capacitance-geometry-study`, `solve-em-problem`; topic_recipe on TL | Smith chart / stub matching interactive; plane-wave explain depth | `CD-EM-HFSS` |
| Analog Electronics | electronics | inferred | partial | mega-yaml | need (extend `circuit-graph` palette) | `bjt-bias-study`, `opamp-amplifier-study` topic_recipes | Feedback/oscillator compose; op-amp as first-class palette parts | `CD-ELEC-PDK` |

**Sem 3 AI-learning takeaway:** Network Theory rides circuit canvas. EM Smith chart and measurements bridge diagrams are the subject-critical compose gaps.

---

## Semester 4

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| EEC-204 Control Systems | control | inferred | **strong** | mega-yaml | **have** (`control-block`, `bode-plant`) | `solve-control-problem`, `control-diagram-to-model`, PID/lead/lag/Routh/second-order studies; python-control | Sem 4 Learn still `inferred` (Sem 5 EET-123 is `provided`) | `CD-SIMULINK-PLANT` |
| EEC-206 Electrical Machines | machines | inferred | partial | mega-yaml | **need** (`machine-eq-circuit`, interactive `phasor`) | `transformer-tests-study`, `induction-torque-slip-study`, `synchronous-regulation-study`, `solve-machines-problem` | Equivalent-circuit authoring + phasor place; no FEA | `CD-MACHINES-FEA` |
| EEC-208 Power Systems-I | power | inferred | partial–strong | mega-yaml | **render-only** → **need** edit (`power-oneline`) | `solve-power-problem`, load-flow topic_recipe, fault studies, pandapower | One-line **edit/confirm** studio; per-unit/T&D notes inferred | `CD-POWER-EMS` |

**Sem 4 AI-learning takeaway:** Control composition is done. Machines eq-circuit + power one-line editor are the critical missing relations for mid-programme cores.

---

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
