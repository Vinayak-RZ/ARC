# Revision graph: draft topic outlines and edges (for your review)

**Role:** Step 2 of [`REVISION_GRAPH_PLAN.md`](REVISION_GRAPH_PLAN.md). Built without Sem 2 material, as you chose. Nothing here is final data: it is a draft for you to correct before it becomes `revision_graph.yaml`.
**Date:** 2026-12-19
**Inputs:** [`REVISION_GRAPH_INTAKE.md`](REVISION_GRAPH_INTAKE.md).

## How to read this

Every line carries a source tag so you can see how sure I am:

| Tag | Meaning |
|---|---|
| **[syl]** | From the IIT Roorkee UG syllabus PDF. That PDF is the **old** syllabus (EEN-xxx codes), matched to your NEP course by title. Topics may differ from what your professor taught. |
| **[slides]** | From the first lecture slides of your NEP course (Sem 5 only so far). |
| **[assumed]** | My guess from the course title. I have no material for it. Check these first. |
| **[you]** | You told me directly. |

The edge table is a proposal. An edge means "you need the first idea to follow the second". `needs` is a real prerequisite, `helps` is useful but you can survive without it.

---

## Part A. Topic outlines

### Sem 1

**MAI-101 Mathematics-I** [syl: MAN-001]. Matrix algebra (rank, inverse, linear systems, eigenvalues). Differential calculus of several variables (partial derivatives, Jacobians, Taylor). Integral calculus (double and triple integrals, Gamma and Beta). Vector calculus (gradient, divergence, curl, line and surface integrals, Green, Gauss, Stokes).

**ECE-101 Fundamentals of Electronics** [your slides L1 to L33 by file name, syl: EEN-106 for detail]. Diodes and rectifier circuits, clippers and clampers, Zener regulation. BJT and FET characteristics and amplifiers. Op-amps and their applications (inverting, non-inverting, active filters). Oscillators and the Barkhausen criterion. Digital basics: Boolean functions, K-map minimisation, NAND/NOR implementation, combinational circuits.

**EEC-101 Programming with C++.** Not used by the graph except as background for AI/ML. Skipped.

### Sem 2 (no material)

**MAI-102 Mathematics-II** [assumed; syl: MAN-002 Mathematical Methods]. Ordinary and partial differential equations. The old syllabus also lists Laplace, Z and Fourier here, but you confirmed your course taught Laplace in Signals and Systems, so those three sit with EEC-104 in the graph and Maths-II keeps ODEs and PDEs.

**EEC-104 Signals and Systems** [you: Laplace; the rest assumed]. Signal types, LTI systems, convolution, Fourier series and transform, **Laplace transform** (first taught here, you confirmed), sampling, Z-transform.

**EEC-102 Basic Electrical Science** [assumed]. KVL and KCL, node and mesh analysis, sinusoidal steady state and phasors, power and power factor, basic magnetic circuits, an introduction to machines.

**ECE-103 Digital Electronics** [assumed]. Sequential circuits, flip-flops, FSMs. Combinational basics are in your Sem 1 slides.

> **Settled:** Laplace is first taught in Signals and Systems (EEC-104), not Maths-II. Fourier series, Fourier transform and Z-transform are placed there too until you say otherwise.

### Sem 3

**EEC-201 Network Theory** [syl: EEN-102]. Network theorems (Thevenin, Norton, superposition, maximum power, reciprocity, Tellegen). Network topology (graphs, trees, incidence matrices). Transient analysis of RL, RC, RLC with Laplace transforms. Network functions (driving-point and transfer). Two-port networks and their parameters. Three-phase circuits, unbalanced networks, **symmetrical components**. Network synthesis (positive real functions, Foster and Cauer forms). Computer-aided analysis. Your files also include magnetic coupling and MATLAB.

**ECC-201, MAB-103, CSE-101.** No usable material. Skipped unless you ask.

### Sem 4

**EEC-204 Control Systems** [syl: EEN-211]. Modelling of physical systems. Transfer functions, block diagrams, signal-flow graphs, Mason's gain formula. Time-domain analysis: first and second order response, steady-state error, system type, P/PI/PID. Stability: Routh criterion, root locus. Frequency response: Bode, polar, **Nyquist**, gain and phase margin. Compensation: lag, lead, lag-lead.

**EEC-206 Electrical Machines** [syl: EEN-201 and EEN-202; your files: transformer, synchronous, DC]. Electromechanical energy conversion. DC machines (windings, emf and torque, generators, motors, speed control). Single-phase and three-phase transformers (equivalent circuit, regulation, efficiency, parallel operation, autotransformer). Induction machines (rotating field, equivalent circuit, torque-slip, starting, speed control). Synchronous machines (emf, armature reaction, regulation, V-curves, parallel operation, hunting).

**EEC-208 Power Systems-I** [syl: EEN-206]. The supply system and voltage levels. Overhead line mechanical design and insulators. Corona. **Line parameters** (R, L, C) and short and medium line models. Underground cables. Tariffs. HVDC. Surges and lightning protection. Travelling waves. (Per-unit and the one-line diagram are reviewed in the next course, so they were likely taught here. [assumed])

**EEC-202 Electrical and Electronic Measurements** [syl: EEN-104; your files: lab experiments]. Instrument characteristics. Galvanometers, PMMC and moving iron meters. Wattmeters and energy meters. Potentiometers. Resistance measurement. **AC bridges** (Hay, Owen, Schering, Wien). Instrument transformers. Magnetic measurements. Your lab covers power measurement, energy meters, LabVIEW and Lissajous patterns.

### Sem 5

**EEC-301 Power Systems-II** [slides; syl: EEN-301 for the analysis half]. Network matrices (Ybus and Zbus). **Load flow** (Gauss-Seidel, Newton-Raphson, fast decoupled). **Short-circuit analysis** (sequence networks, balanced and unbalanced faults). **Stability** (swing equation, power-angle curve, equal-area criterion). Economic operation (dispatch and unit commitment). Load-frequency control and AGC. **Protection**: relays, overcurrent and distance protection, protection of lines, transformers, generators and busbars, circuit breakers.

**EEC-303 Power Electronics** [slides; syl: EEN-303]. Module 1: power devices and diodes (SCR, MOSFET, IGBT). Module 2: single-phase controlled rectifiers, converter-fed DC drives, AC regulators. Module 3: electric drives, load torque-speed characteristics, stability of drives. Module 4: DC-DC converters and DC drive operation. Module 5: inverters (voltage and current source), V/f control of induction motors, slip power recovery.

**EEC-351 Fundamentals of AI/ML.** Slides only, and no text could be read. Skipped for now.

**EET-I Industrial Controller Design.** Tutorials only. Skipped for now.

---

## Part B. Draft concepts and edges

Lane is the row on the map. Semester is derived from the course. The `src` column uses the tags above.

### Concepts (about 55)

| Lane | Sem | Concepts |
|---|---|---|
| Maths | 1 | Matrices and eigenvalues, Multivariable calculus, Vector calculus |
| Maths | 2 | ODEs *(assumed)* |
| Electronics | 1 | Diode circuits, BJT and FET amplifiers, Op-amp circuits, Active filters and oscillators, Boolean algebra and K-maps |
| Circuits | 2 | KVL, KCL and node/mesh analysis, Phasors and AC steady state *(assumed)* |
| Signals | 2 | LTI systems and convolution *(assumed)*, **Laplace transform** *(you)*, Fourier series *(assumed)*, Fourier transform *(assumed)*, Z-transform *(assumed)* |
| Circuits | 3 | Network theorems, Network graphs and matrices, Transient analysis (RLC), Network functions, Two-port networks, Three-phase systems, Symmetrical components, Magnetically coupled circuits |
| Control | 4 | System modelling, Transfer function and block diagrams, Time response and steady-state error, Routh stability, Root locus, Frequency response (Bode, Nyquist), PID and compensation |
| Machines | 4 | Energy conversion and magnetic circuits, DC machines, Transformer equivalent circuit, Three-phase transformers, Induction machine and torque-slip, Synchronous machine |
| Power | 4 | Per-unit system *(assumed)*, Transmission line parameters, Line models (short, medium), Travelling waves and surges |
| Measurements | 4 | Analog meters and wattmeters, AC bridges, Instrument transformers |
| Power | 5 | Network matrices (Ybus, Zbus), Load flow, Short-circuit analysis, Power system stability, Economic dispatch, Load-frequency control, Protective relaying |
| Power electronics | 5 | Power devices, Controlled rectifiers, DC-DC converters, Inverters and PWM, Drives and V/f control |

### Edges

`n` = needs, `h` = helps.

| # | From | To | Kind | Why (one sentence) | Src |
|---|---|---|---|---|---|
| 1 | Matrices and eigenvalues | Frequency response (Bode, Nyquist) | h | Poles are roots of a characteristic polynomial, found like eigenvalues. | assumed |
| 2 | ODEs | Transient analysis (RLC) | n | An RLC transient is a second-order linear ODE with a forcing term. | syl |
| 3 | ODEs | Time response and steady-state error | n | First- and second-order responses are the solutions of their ODEs. | syl |
| 4 | Laplace transform | Transient analysis (RLC) | n | The syllabus solves RL, RC and RLC step and impulse responses with Laplace transforms. | syl, you |
| 5 | Laplace transform | Transfer function and block diagrams | n | A transfer function is a ratio of Laplace transforms with zero initial conditions. | syl, you |
| 6 | LTI systems and convolution | Transfer function and block diagrams | n | The transfer function is the Laplace transform of the impulse response. | assumed |
| 7 | Laplace transform | Network functions | n | Driving-point and transfer functions are rational functions in s. | syl, you |
| 8 | Fourier series | Power electronics: Controlled rectifiers | h | Output harmonics and ripple are found from a Fourier series. | assumed |
| 9 | Fourier transform | Frequency response (Bode, Nyquist) | h | Frequency response is the transform evaluated on the jω axis. | assumed |
| 10 | Phasors and AC steady state | Network theorems | n | AC network theorems are phasor versions of the DC ones. | syl |
| 11 | Phasors and AC steady state | Three-phase systems | n | A balanced three-phase system is analysed one phase at a time as a phasor circuit. | syl |
| 12 | Phasors and AC steady state | Transformer equivalent circuit | n | The equivalent circuit is solved with phasors and impedances. | assumed |
| 13 | KVL, KCL and node/mesh analysis | Network theorems | n | Thevenin and superposition are derived from the circuit laws. | assumed |
| 14 | Network theorems | Transformer equivalent circuit | h | Referring impedances across the transformer uses Thevenin-style reduction. | assumed |
| 15 | Transient analysis (RLC) | Time response and steady-state error | n | Second-order control response is the same damped RLC behaviour with different names. | syl |
| 16 | Network functions | Transfer function and block diagrams | n | Poles and zeros from network functions carry straight over to transfer functions. | syl |
| 17 | Two-port networks | Line models (short, medium) | n | A transmission line is a two-port described by ABCD parameters. | syl |
| 18 | Three-phase systems | Transformer: Three-phase transformers | n | Delta and star connections and line-phase relations come from three-phase circuits. | syl |
| 19 | Three-phase systems | Synchronous machine | n | A synchronous generator is a balanced three-phase source. | assumed |
| 20 | Three-phase systems | Per-unit system | n | Per-unit bases are defined with three-phase MVA and line voltage. | assumed |
| 21 | Symmetrical components | Short-circuit analysis | n | Unbalanced faults are solved with sequence networks. | syl |
| 22 | Symmetrical components | Protective relaying | h | Negative- and zero-sequence quantities detect unbalanced faults. | assumed |
| 23 | Magnetically coupled circuits | Transformer equivalent circuit | n | A transformer is two magnetically coupled coils. | assumed |
| 24 | Energy conversion and magnetic circuits | DC machines | n | Torque and emf equations come from energy conversion. | syl |
| 25 | Energy conversion and magnetic circuits | Induction machine and torque-slip | n | Torque in the rotating-field machine is derived from energy conversion. | syl |
| 26 | Transformer equivalent circuit | Induction machine and torque-slip | n | The induction machine equivalent circuit is a transformer with a rotating secondary. | assumed |
| 27 | Transformer equivalent circuit | Per-unit system | h | Per-unit values make the transformer ratio disappear. | assumed |
| 28 | Synchronous machine | Power system stability | n | The swing equation models the synchronous machine rotor. | syl |
| 29 | Per-unit system | Load flow | n | Load flow is solved in per-unit on one base. | syl |
| 30 | Per-unit system | Short-circuit analysis | n | Fault levels are computed in per-unit and converted back. | syl |
| 31 | Transmission line parameters | Line models (short, medium) | n | The models are built from the line's R, L and C. | syl |
| 32 | Line models (short, medium) | Load flow | n | Ybus is built from the line models. | syl |
| 33 | Line models (short, medium) | Power system stability | n | Power transfer between machines depends on the line reactance. | syl |
| 34 | Travelling waves and surges | Protective relaying | h | Surge arresters and relay timing rest on fast transient behaviour. | assumed |
| 35 | Network graphs and matrices | Network matrices (Ybus, Zbus) | n | Ybus is the node admittance matrix from network theory. | syl |
| 36 | Network matrices (Ybus, Zbus) | Load flow | n | The load-flow equations are written with Ybus. | syl |
| 37 | Network matrices (Ybus, Zbus) | Short-circuit analysis | n | Fault currents come from Zbus. | syl |
| 38 | Short-circuit analysis | Protective relaying | n | Relay settings are chosen from fault current levels. | slides |
| 39 | Power system stability | Load-frequency control | h | Frequency deviation follows the same swing dynamics. | assumed |
| 40 | Transfer function and block diagrams | Time response and steady-state error | n | Response is computed from the transfer function. | syl |
| 41 | Time response and steady-state error | Routh stability | n | Stability is the requirement that the response decays. | syl |
| 42 | Routh stability | Root locus | n | The locus shows how closed-loop poles cross into instability. | syl |
| 43 | Root locus | PID and compensation | n | Compensators are designed by moving the poles. | syl |
| 44 | Frequency response (Bode, Nyquist) | PID and compensation | n | Lag and lead networks are designed on Bode plots. | syl |
| 45 | Transfer function and block diagrams | Frequency response (Bode, Nyquist) | n | The Bode plot is the transfer function with s = jω. | syl |
| 46 | PID and compensation | Drives and V/f control | h | A speed or current loop in a drive is a feedback controller. | assumed |
| 47 | Transfer function and block diagrams | Load-frequency control | h | LFC is a feedback loop with a governor and turbine transfer function. | assumed |
| 48 | Diode circuits | Controlled rectifiers | n | Controlled rectifiers are diode rectifiers with the switch timing controlled. | slides |
| 49 | BJT and FET amplifiers | Power devices | h | MOSFET and IGBT behaviour builds on transistor operation. | assumed |
| 50 | Op-amp circuits | PID and compensation | h | Analog PID controllers are op-amp circuits. | syl |
| 51 | Boolean algebra and K-maps | Inverters and PWM | h | PWM generation uses digital logic and comparators. | assumed |
| 52 | Controlled rectifiers | DC-DC converters | h | Both rely on switching and average-value analysis. | slides |
| 53 | DC-DC converters | Inverters and PWM | h | An inverter uses the same switching and PWM ideas. | slides |
| 54 | DC machines | Drives and V/f control | n | The DC drive module controls a DC motor's speed and torque. | slides |
| 55 | Induction machine and torque-slip | Drives and V/f control | n | V/f control relies on the torque-slip relation. | slides |
| 56 | Controlled rectifiers | Drives and V/f control | n | A converter-fed DC drive uses a controlled rectifier. | slides |
| 57 | Analog meters and wattmeters | Instrument transformers | h | Instrument transformers extend the meter range. | syl |
| 58 | Phasors and AC steady state | AC bridges | n | Bridge balance conditions are complex impedance equations. | syl |

---

## Part C. What I need from you

1. **Sem 2 is mostly guesswork.** Check every `assumed` row. Laplace is confirmed.
2. **Where do Fourier series, Fourier transform and Z-transform belong?** I put them in Signals and Systems with Laplace. Tell me if any was Maths-II instead. If Signals and Systems or Basic Electrical Science teach something different, tell me, or send the slide titles.
3. **Edge review.** Mark each row keep, change, or drop by its number. Any form works, for example "drop 12 and 33, change 7 to helps".
4. **Anything missing.** What did you actually have to go back for in Sem 4 and 5? Those are the edges that matter most.
5. **Notes.** Once the edges are agreed I write one short revision note per concept from your material. For notes I will read the relevant chapters of your notes, not only the headings.

Nothing from this file becomes data until you approve it.
