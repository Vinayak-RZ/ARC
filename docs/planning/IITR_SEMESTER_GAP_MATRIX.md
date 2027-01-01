# IITR semester × capability gap matrix

**Role:** Product bound analysis for AI-assisted UG EE learning against the IIT Roorkee NEP-style Learn rail.  
**Authority:** [`../curriculum-map.md`](../curriculum-map.md), [`../../src/electrical_engineer/learn/curriculum.yaml`](../../src/electrical_engineer/learn/curriculum.yaml), [`../ARCHITECTURE.md`](../ARCHITECTURE.md) §0, [`../WORKFLOWS.md`](../WORKFLOWS.md), [`../CANNOT_DO.md`](../CANNOT_DO.md).  
**Date:** 2026-11-28  
**Since then:** Signals Studio, the Smith chart, digital timing, and pages for bridges, machines, a power line and converters exist. The `need` marks below are from November.  
**Semesters corrected:** January 2027, from the [department's programme structure](https://iitr.ac.in/Departments/Electrical%20Engineering%20Department/static/Academics/Structure/UG/Structure_B.Tech_EE_NEP.pdf), pages 4 to 6. Odd semesters run in autumn, even ones in spring.
**Not:** eval gold design; not a promise to ship every `need` row in one graph.

## Legend

| Column | Meaning |
|--------|---------|
| **Subject** | Code + title from `curriculum.yaml` |
| **Pack** | Curriculum pack id (`null` = outside EE solver packs) |
| **Source** | `provided` (course HTML + topic recipes) or `inferred` (outline / units only) |
| **Solve** | Deterministic check depth: `strong` / `partial` / `thin` / `none` |
| **Explain** | Notes depth: `provided` / `mega-yaml` / `inferred` |
| **Studio** (was Compose) | Interactive **Studio** authoring of the subject’s canonical artifact: `have` / `render-only` / `need` / `out` |
| **Recipes / engines** | Named YAML + providers that already bind |
| **Gap** | What students+agents still lack for learning along with AI |
| **Cannot-do** | Existing honest hole id, if any |

**Studio** is the critical column (product family: **Studios**). Circuits already have a capped place-and-wire canvas (`graph.json`). Control has Control Studio. **Digital Studio** covers FSM + truth/K-map + sequence simulate. Most other subjects can only **render** figures from engines, not let the student/agent **author** the graph and bind a check.

Pattern to reuse for every `need`: typed JSON artifact → UI confirm/edit → library re-render → optional engine bind. Never LLM pixel schematics. Prefer capped **Studios** over new chat-only verbs. New capability ids require a curriculum gap + [`CANNOT_DO.md`](../CANNOT_DO.md) close-out ([`ARCHITECTURE.md`](../ARCHITECTURE.md) §0.1).

Score keys for Studio kinds: see [Studio registry](#studio-registry).

---

## Studio registry

| Kind | Status | Artifact (proposed or as-built) | Packs | Capability path | Notes |
|------|--------|----------------------------------|-------|-----------------|-------|
| `circuit-graph` | **have** | `graph.json` → netlist | circuits, electronics (analog) | `lumped-circuit-sim`, `ingest-figure` | Capped 16 parts / 24 wires (CD-KICAD) |
| `control-block` | **have** | `control_diagram.json` | control | `lti-analysis`, `ingest-figure` | Control Studio + python-control |
| `fsm` | **have** (Digital Studio) | `arc.digital_studio.v1` session | electronics (digital), control (discrete) | `algebraic-check` + sequence simulate | FSM + transition table + Sim dock |
| `truth-table` | **have** (Digital Studio) | same session `combinational` | electronics | `algebraic-check` | Truth table panel |
| `kmap` | **have** (Digital Studio) | same + `kmap_minimize` | electronics | `algebraic-check` | Gray-code K-map + Minimize |
| `timing-waveform` | **need** | `timing.json` (signals × time) | electronics, power_electronics | `render-figure`; PE may bind `converter-model` | Digital timing + rectifier/PWM waveforms |
| `signal-flow` | **need** | `signal_graph.json` (blocks / convolution operands) | signals | `signal-analysis`, `lti-analysis` | Convolution / LTI block compose beyond Control Studio |
| `phasor` | **render-only** | Visual Kit `waveform.phasor` | circuits, machines | `render-figure`, `machine-model` | Engine can draw; student cannot place vectors interactively |
| `machine-eq-circuit` | **need** | `machine_circuit.json` | machines | `machine-model` | Transformer / IM / sync equivalent circuit authoring |
| `power-oneline` | **render-only** | Visual Kit `power.oneline_bus` + study onelines | power | `power-network-study`, `render-figure` | Render + protection study diagrams; no capped edit/confirm studio |
| `bode-plant` | **have** | via Control Studio | control | `lti-analysis` | Covered |
| `converter-topology` | **need** | `converter_graph.json` (switch network) | power_electronics | `converter-model`; optional `lumped-circuit-sim` | Buck/boost/rectifier topology authoring |
| `smith-chart` | **need** | `smith.json` (Γ points, stubs) | em | `fields-analytic`, `render-figure` | TL stub matching; no core course |
| `ladder-logic` | **out** | — | control (PLC elective) | — | Live PLC = `CD-PLC`; study-only diagrams deferred |

---

## Semester 1

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| PHI-101 Physics-I | em | inferred | thin | inferred | render-only | `solve-em-problem`, `explain-em`; units electrostatics/magnetostatics; `capacitance-geometry-study` | Vector/EM unit notes thin; no interactive field/diagram compose | `CD-EM-HFSS` |
| Mathematics I | maths | inferred | partial | mega-yaml | out (symbolic, not a studio) | `solve-maths-for-ee`, `explain-maths-for-ee`; Laplace/Fourier units | CAS depth limited | `CD-MATHS-CAS`, `CD-LAPLACE-IMPROPER` |
| ECE-101 Fundamentals of Electronics | electronics | inferred | partial | mega-yaml | need (`circuit-graph` for analog; **no** device-bias canvas beyond RLC allowlist) | `bjt-bias-study`, `opamp-amplifier-study`, `solve-electronics-problem` | Device schematic beyond RLC palette; notes inferred | `CD-ELEC-PDK`, `CD-TAPEOUT` |

**Sem 1 AI-learning takeaway:** Electronics needs the pattern of the circuit canvas for bias/op-amp nets once the palette grows; Physics/Maths stay check + notes, not studios.

---

## Semester 2

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| EEC-104 Signals and Systems | signals | inferred | partial | mega-yaml | **need** (`signal-flow`) | `fourier-series-study`, `convolution-study`, `dft-spectrum-study`, `sampling-aliasing-study`, `laplace-inverse-study`, `solve-signals-problem` | No interactive convolution / signal-flow authoring; units_from pack only | `CD-SIGNALS-MATLAB` |
| EEC-102 Basic Electrical Science | circuits | inferred | **strong** | mega-yaml | **have** (`circuit-graph`) | `solve-circuit-problem`, `simulate-circuit`, Thevenin/resonance/two-port studies; ngspice | Learn rail still `inferred` (no provided notes); deepen topic → recipe links | — |
| ECE-103 Digital Electronics | electronics | inferred | partial | mega-yaml | **need** (`fsm`, `truth-table`, `kmap` UI, `timing-waveform`) | `kmap-minimization-study` (solver only); `solve-electronics-problem` | **Highest Sem 2 compose gap:** FSM studio + truth table + timing; sequential unit `11-sequential-logic-fsm` has no artifact bind | `CD-KMAP-GT6` |
| Mathematics II | maths | inferred | thin–partial | mega-yaml | out | maths solve/explain; z-transform / probability units | Numeric methods / RV depth thin | `CD-MATHS-CAS` |

**Sem 2 AI-learning takeaway:** Digital FSM composition is the next Control-Studio-class surface. Signals need a lighter graph for convolution/sampling before Sem 6 DSP.

---

## Semester 3

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| EEC-201 Network Theory | circuits | inferred | **strong** | mega-yaml | **have** | `resonance-study`, `two-port-study`, simulate/solve circuits; topic_recipes wired | Three-phase / graph-theory visuals thin; notes inferred | — |

**Sem 3 AI-learning takeaway:** Network Theory rides circuit canvas.

### Topics with no core course of their own

The programme structure lists no core course in electromagnetic fields or analog electronics. The topics stay here because Arc covers them.

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| Electromagnetic Fields | em | inferred | partial | mega-yaml | **need** (`smith-chart`); TL render thin | `line-parameters-study`, `capacitance-geometry-study`, `solve-em-problem`; topic_recipe on TL | Smith chart / stub matching interactive; plane-wave explain depth | `CD-EM-HFSS` |
| Analog Electronics | electronics | inferred | partial | mega-yaml | need (extend `circuit-graph` palette) | `bjt-bias-study`, `opamp-amplifier-study` topic_recipes | Feedback/oscillator compose; op-amp as first-class palette parts | `CD-ELEC-PDK` |

---

## Semester 4

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| EEC-204 Control Systems | control | inferred | **strong** | mega-yaml | **have** (`control-block`, `bode-plant`) | `solve-control-problem`, `control-diagram-to-model`, PID/lead/lag/Routh/second-order studies; python-control | Sem 4 Learn still `inferred` (Sem 5 EET-123 is `provided`) | `CD-SIMULINK-PLANT` |
| EEC-206 Electrical Machines | machines | inferred | partial | mega-yaml | **need** (`machine-eq-circuit`, interactive `phasor`) | `transformer-tests-study`, `induction-torque-slip-study`, `synchronous-regulation-study`, `solve-machines-problem` | Equivalent-circuit authoring + phasor place; no FEA | `CD-MACHINES-FEA` |
| EEC-208 Power Systems-I | power | inferred | partial–strong | mega-yaml | **render-only** → **need** edit (`power-oneline`) | `solve-power-problem`, load-flow topic_recipe, fault studies, pandapower | One-line **edit/confirm** studio; per-unit/T&D notes inferred | `CD-POWER-EMS` |
| EEC-202 Electrical and Electronic Measurements | measurements | inferred | partial | mega-yaml | need (instrument / bridge diagram) | `bridge-balance-study`, `meter-range-extension-study`, `solve-measurements-problem` | No bridge/schematic compose; no live bench | `CD-MEAS-BENCH` |

**Sem 4 AI-learning takeaway:** Control composition is done. Machines eq-circuit + power one-line editor are the critical missing relations for mid-programme cores, then a bridge diagram for Measurements.

---

## Semester 5

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| EEC-301 Power Systems-II | power | **provided** | **strong** | **provided** | render-only (`power-oneline`, swing/AGC/ED figures) | `critical-clearing-study`, `smib-swing-study`, `ed-lambda-study`, `ed-penalty-study`, `lfc-single-area-study`, `agc-two-area-study`, protection/IDMT/differential/mho/RRRV studies; Visual Kit swing/AGC/ED | Deepest PSA + traps; still no interactive one-line / relay-coordination canvas | `CD-POWER-EMS` |
| EEC-303 Power Electronics | power_electronics | **provided** | **strong** | **provided** | **need** (`converter-topology`, `timing-waveform`) | rectifier 1ph/3ph, boost, buck-boost, six-step, SPWM studies; `solve-drives-problem`; rectifier lab HTML | Topology authoring + waveform compose for rectifier/PWM labs | `CD-PE-HIL`, `CD-SPWM-OVERMOD` |
| EET-123 Industrial Controller Design I | control | **provided** | **strong** | **provided** | **have** | Control Studio + PID/lead/lag/Routh/second-order + `solve-control-problem`; lead lab | Compensator-as-circuit topic still thin on compose (analog lead network on circuit canvas) | `CD-SIMULINK-PLANT` |
| EEC-351 Fundamentals of AI/ML | null | inferred | none | inferred | out | — | Outside Arc EE solver packs; do not invent ML capabilities here | — |

**Sem 5 AI-learning takeaway:** Notes+recipes are the template for earlier semesters. Remaining Sem 5 gaps are **compose**: converter topology, PE waveforms, power one-line edit — not more essay YAML.

---

## Semester 6

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| EEL-302 Electric Drives | machines | inferred | partial | inferred | need (drive chain / oneline) | `solve-drives-problem`; drives oneline helpers in control/study diagrams | Units_from electives path thin; no drive-chain studio | `CD-MACHINES-FEA` |
| EEL-355 Digital Signal Processing | signals | inferred | thin–partial | inferred | **need** (`signal-flow`, spectrum UI) | DFT/sampling/Fourier studies; `solve-signals-problem` | Filter design compose; CD-SIGNALS-MATLAB for toolbox depth | `CD-SIGNALS-MATLAB` |
| Microprocessors | electronics | inferred | thin | inferred | need (memory-map / bus diagram — study only) | electronics solve/explain mega-yaml | No MCU ISA simulator product; keep study-level | — |

**Sem 6 AI-learning takeaway:** Drives and DSP inherit Sem 2/4 compose needs; avoid full MCU product scope.

---

## Semester 7

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| Protection and Switchgear | power | inferred | **strong** (overlap Sem 5) | inferred | render-only → need coordination canvas | IDMT / coordination / differential / mho / RRRV studies | Sem 7 elective outline; reuse Sem 5 engines; add coordination compose | — |
| High Voltage | power | inferred | thin | inferred | out / render-only | power solve/explain | UG intro only; no lab HV product | — |
| Renewables intro | power | inferred | thin | inferred | render-only | power path + unmatched | Study-level; no EMS | `CD-POWER-EMS` |

---

## Semester 8

| Subject | Pack | Source | Solve | Explain | Compose | Recipes / engines | Gap | Cannot-do |
|---------|------|--------|-------|---------|---------|-------------------|-----|-----------|
| Utilization | power | inferred | thin | inferred | out | unmatched / power explain | Low priority vs cores | — |
| Communication (EEE) | signals | inferred | thin | inferred | out | signals path | Not a full ECE communications product | — |
| PLC / industrial | control | inferred | none (actuation) | inferred | **out** | — | Live plant actuation forbidden | **`CD-PLC`** |

---

## Ranked Studio backlog (follow-on implementation)

Ordered for a **separate** implementation plan after this matrix. Reuse Control Studio / circuit canvas law: JSON schema, capped palette, library render, optional engine bind.

| Rank | Surface | Why critical | First semester hit | Proposed artifact | Caps / capability |
|------|---------|--------------|--------------------|-------------------|-------------------|
| **1** | **Digital Studio (FSM)** | Shipped: sequence simulate + transition table | Sem 2 ECE-103 | `arc.digital_studio.v1` | See `skills/ui-digital` |
| **2** | Truth-table + K-map UI | Shipped inside Digital Studio | Sem 2 | same session | `kmap_minimize` bind |
| **3** | Converter-topology + PE timing waveforms | Sem 5 `provided` PE labs still cannot author switch networks / rectifier timing | Sem 5 EEC-303 | `converter_graph.json`, `timing.json` | `converter-model` / optional SPICE; CD-PE-HIL stays |
| **4** | Machine equivalent-circuit + interactive phasor | Mid-programme machines viva/lab numerics | Sem 4 EEC-206 | `machine_circuit.json`, extend phasor props | `machine-model` + `render-figure` |
| **5** | Power one-line edit/confirm | PSA/protection already render; agents still invent topology | Sem 4–5 | capped `oneline.json` | `power-network-study` after confirm; study-level only |

**Next after top 5 (not ranked for immediate follow-on):** `signal-flow` (Sem 2/6), `smith-chart` (no core course), measurements bridge diagram, extended analog palette on `circuit-graph`.

### Capability id rule

- Prefer **reuse**: `algebraic-check`, `render-figure`, `ingest-figure`, `lti-analysis`, `machine-model`, `converter-model`, `power-network-study`, `signal-analysis`, `fields-analytic`.
- Do **not** mint session verbs (`draw_fsm_guess`).
- Add an ARCHITECTURE §0.1 capability **only** when a typed model cannot map onto the table and a CANNOT_DO row is closed.

---

## Coverage snapshot

| Sem | Subjects | `provided` notes | Strongest compose | Biggest compose hole |
|-----|----------|------------------|-------------------|----------------------|
| 1 | 3 | 0 | — | electronics device palette |
| 2 | 4 | 0 | `circuit-graph` | **`fsm` + digital suite** |
| 3 | 1 | 0 | `circuit-graph` | — |
| 4 | 4 | 0 | `control-block` | `machine-eq-circuit`, `power-oneline` edit, measurements diagram |
| 5 | 4 | 3 EE + AI/ML out | control + PSA engines | `converter-topology`, PE timing |
| 6 | 3 | 0 | — | DSP signal-flow, drives chain |
| 7 | 3 | 0 | protection solvers | coordination canvas |
| 8 | 3 | 0 | — | PLC out (`CD-PLC`) |

---

## Sources in-repo

- [`../../src/electrical_engineer/learn/curriculum.yaml`](../../src/electrical_engineer/learn/curriculum.yaml) — semester subject list
- [`../../knowledge/courses/INDEX.yaml`](../../knowledge/courses/INDEX.yaml) — EEC-301, EEC-303, EET-123 HTML
- [`../WORKFLOWS.md`](../WORKFLOWS.md) — recipe catalog
- [`../../src/electrical_engineer/visual_kit/render.py`](../../src/electrical_engineer/visual_kit/render.py) — render-only Visual Kit kinds
- [`../ui-ia.md`](../ui-ia.md) — circuit confirm canvas bound
- [`../CANNOT_DO.md`](../CANNOT_DO.md) — honest holes
