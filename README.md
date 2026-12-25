<p align="center">
  <img src="assets/brand/arc-mascot-readme.png" width="140" alt="Arc">
</p>

<h1 align="center">Arc</h1>

<p align="center">
  <strong>The open-source, AI-native electrical engineering workspace.</strong><br>
  Learn by dragging, solve with real solvers, simulate circuits and loops, and collaborate with coding agents without losing track of verified numbers.
</p>

<p align="center">
  <a href="https://arc-ui-preview.vercel.app"><img src="https://img.shields.io/badge/live%20preview-arc--ui--preview.vercel.app-285fc5" alt="Live UI Preview"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-2ea043" alt="Apache License 2.0"></a>
  <a href=".github/workflows/ci.yml"><img src="https://github.com/Vinayak-RZ/ARC/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

<p align="center">
  <a href="#interactive-home-and-live-circuit"><b>Home</b></a> ·
  <a href="#learn-practise-and-the-revision-map"><b>Learn &amp; Revision map</b></a> ·
  <a href="#studios"><b>Studios</b></a> ·
  <a href="#library-engineering-reading-room"><b>Library</b></a> ·
  <a href="#ai-native-agents-and-verification"><b>Agents &amp; MCP</b></a> ·
  <a href="#quick-start"><b>Quick start</b></a> ·
  <a href="#try-these-prompts"><b>Prompts</b></a> ·
  <a href="docs/CANNOT_DO.md"><b>Cannot-do</b></a> ·
  <a href="LICENSE"><b>License</b></a>
</p>

<p align="center">
  <img src="docs/assets/readme/arc-home-live.gif" width="960" alt="Arc Home stage: dragging the resistor on a live series RLC circuit shifts the capacitor voltage step response between oscillating and settling smoothly, then scrolling to Will it oscillate and answering draws the damped curve and explanation">
</p>
<p align="center"><sub><b>Electrical engineering you can touch.</b> Drag the resistor, coil, or capacitor directly on the live RLC circuit, watch the capacitor voltage curve respond in real time, then test your intuition on <i>Will it oscillate?</i> below. Recorded straight from the local Arc app.</sub></p>

Arc brings interactive lessons, practice problems, engineering studios, a source-cited standards library, and real simulation engines into one local lab. Use it standalone with no AI required, or connect **Cursor**, **Claude Code**, **Codex**, or **ChatGPT desktop** over MCP so your agent works against the same circuits, recipes, and solvers.

> **Core rule:** if a number was not verified by a real solver or deterministic check, Arc labels it `unchecked`.

---

## Interactive Home and live circuit

Home opens on a full-bleed Circuits blue stage wired from top to bottom. Flip the switch, drag the **resistor**, **coil**, or **capacitor** right on the schematic, and see peak overshoot and damping update live before you scroll down to the **Will it oscillate?** check.

<p align="center">
  <img src="docs/assets/readme/arc-home.png" width="960" alt="Arc Home screenshot showing the Big colour Circuits blue stage, live RLC circuit with golden current dots, yellow step response peaking at 7.6 V before settling at 5.0 V, and action buttons for Continue, Practise, and Your own numbers">
</p>

From the hero you can jump straight back into your last unfinished lesson (**Continue**), open **Practise**, or launch **Your own numbers** to plug values directly into a solver form without needing an AI.

---

## Learn, Practise, and the Revision map

Arc organizes an entire electrical engineering degree around drag-to-learn intuition, procedural problem sets, and a connected prerequisite map:

- **44 interactive lessons** covering circuits, electronics, signals, control, machines, power systems, power electronics, and measurements.
- **71 Practise question types** (out of **80 solver forms** total) that regenerate fresh numbers on every attempt and give arithmetic-aware hints instead of generic guesses.
- **53 Revision map concepts** across **9 areas** and **12 subjects**, linked by **73 prerequisite edges**, with four synchronized views: **Roadmap**, **Board**, **Map**, and **Outline**.

<p align="center">
  <img src="docs/assets/readme/arc-revision-map.gif" width="960" alt="Arc Revision map tour: starting on the purple Roadmap wire, selecting RLC transients to shift the stage to Circuits blue, switching to the Map view, and clicking Diode circuits to shift the header to Electronics teal with a 3-across KaTeX formulas dock">
</p>
<p align="center"><sub><b>Your whole degree on one wire.</b> Navigate from the Roadmap wire to the Map view, click any topic node, and the stage shifts to that subject's colour while opening a compact horizontal KaTeX formulas dock directly below the graph.</sub></p>

<table>
<tr>
<td width="50%"><img src="docs/assets/readme/arc-learn.png" alt="Arc Learn page in Signals orange showing the featured lesson Why do wheels spin backwards in films? with a sine-wave sampling graphic above a 44-spine rainbow lesson rack"></td>
<td width="50%"><img src="docs/assets/readme/arc-practise.png" alt="Arc Practise page showing a 4-column Big colour poster mosaic for Induction motor speed, A surge meets a new line, Boost converter, and Largest eigenvalue"></td>
</tr>
<tr>
<td><b>Learn shelf.</b> Every lesson sits on a colour-coded 44-spine rack sorted by subject. Open any card to drag parameters, answer checkpoint prompts, and inspect the equations when you want them.</td>
<td><b>Practise mosaic.</b> Pick a visual prompt, solve with fresh randomized values, or switch to <b>Your own numbers</b> and <b>Saved runs</b> to revisit past calculations with full working.</td>
</tr>
</table>

---

## Studios

Under **Studios**, Arc ships **12 interactive labs** arranged as a full-bleed colour spine mosaic. Expand any spine to preview and tweak it live right on the shelf, then open the full studio.

<p align="center">
  <img src="docs/assets/readme/arc-studios.png" width="960" alt="Arc Studios shelf showing the full-bleed vertical colour spine mosaic with Machines expanded in green, displaying a live torque-speed curve at 1399 rpm and 122 N·m load slider">
</p>

| Group | Studios | What you can do |
|-------|---------|-----------------|
| **Builder studios (4)** | **Circuit**, **Control**, **Digital**, **Signals** | Wire RLC schematics backed by ngspice (or LTspice); build PID and compensator loops with step, Root locus, Nyquist, and Bode plots via python-control; draw Moore/Mealy FSMs, check static hazards, and inspect flip-flop setup/hold slack; explore convolution, Fourier, Laplace, sampling/aliasing, and filters. |
| **Focused labs (8)** | **DC to DC**, **Rectifiers**, **Inverters**, **Machines**, **Power**, **Smith chart**, **Bridges**, **Meters** | Interactive single-topic workbenches with direct sliders, units, live waveforms or vector diagrams, and direct links to matching lessons and practice problems. |

<table>
<tr>
<td width="50%">
<img src="docs/assets/readme/circuit-studio-rlc-light.png" alt="Circuit Studio: series RLC with a 10 V step; ngspice capacitor voltage peaks at 11.630 V at 3.628 ms with 16.30 percent overshoot">
<br><sub><b>Circuit Studio.</b> Wire schematics backed by ngspice with live step and frequency plots.</sub>
</td>
<td width="50%">
<img src="docs/assets/readme/control-pid-dc-motor-light.png" alt="Control Studio: Step, Sum, PID, DC motor, Scope loop with phase margin 94.6 degrees and step response settling in 0.43 s">
<br><sub><b>Control Studio.</b> Build feedback loops with live step response, Bode, Root locus, and Nyquist plots.</sub>
</td>
</tr>
<tr>
<td width="50%">
<img src="docs/assets/readme/digital-state-machine-mealy-light.png" alt="Digital Studio: 101 sequence detector as a three-state Mealy machine with state table, D flip-flop equations, and waveform">
<br><sub><b>Digital Studio.</b> Draw Moore/Mealy FSMs, inspect static hazards, and check flip-flop timing slack.</sub>
</td>
<td width="50%">
<img src="docs/assets/readme/signals-sampling-aliasing-light.png" alt="Signals Studio: 3 Hz cosine sampled at 4 Hz aliasing to an apparent 1 Hz tone">
<br><sub><b>Signals Studio.</b> Explore convolution, Fourier, Laplace, sampling/aliasing, and filters interactively.</sub>
</td>
</tr>
</table>

---

## Library: Engineering Reading Room

Arc includes a built-in **Library** split into two colour-shifting stages: **Reference** (bundled engineering standards on Circuits blue, shifting to each shelf's subject colour when opened) and **Your documents** (local textbooks, PDFs, and class notes searched privately on your machine on Electronics teal).

<p align="center">
  <img src="docs/assets/readme/arc-library-tour.gif" width="960" alt="Arc Library tour: starting on Circuits blue with the 12-spine standards rack and 4x3 mosaic, clicking Overhead conductors to shift the entire stage to Power systems yellow, opening the ACSR Zebra IS 398 datasheet plate, and switching to Your documents on Electronics teal">
</p>
<p align="center"><sub><b>Every number cites its source.</b> Open any standards shelf to inspect source-compared records (like ACSR Zebra per IS 398 Part II 1996), or switch to <b>Your documents</b> to search local PDFs and Markdown notes without uploading anything off your computer.</sub></p>

<p align="center">
  <img src="docs/assets/readme/arc-library.png" width="960" alt="Arc Library Reading Room on Circuits blue showing the 42 records across 12 shelves rack, search bar, and touching 4x3 standards shelf mosaic with custom technical emblems">
</p>

The bundled Reference vault ships **42 records across 12 shelves** (plus `course_context` metadata, 13 domains / 45 records total in `/api/reference`): Overcurrent protection (`IEC 60255`), Standard test systems (`IEEE / MATPOWER`), Overhead conductors (`IS 398 / ASTM`), Semiconductors (`Datasheets`), Machines (`NEMA MG 1`), Power quality (`IEEE 519-2022`), Transformers (`IEC 60076-1`), Short circuit (`IEC 60909`), NEC wiring (`NEC 310.16`), Earthing &amp; safety (`IEEE 80`), Indian grid (`IEGC / IS 12360`), and Low-voltage protection (`IEC 60898 / 60364`).

---

## AI-native agents and verification

Arc is designed to sit **underneath** your coding assistant over MCP (`stdio`). General assistants explain concepts well, but they can still pick the wrong power-angle stage, flip a tie-flow sign, or violate a generator limit. Arc gives the assistant **81 named lab recipes**, **12 EE specialist cards**, real simulators, and deterministic gates so every claim is checked against a solver or clearly marked **`unchecked`**.

<p align="center">
  <img src="docs/assets/readme/arc-agents.png" width="960" alt="Arc standalone Agents page on Circuits blue showing live solver readiness, verified runs count, the Your agent to Arc engine to Verified wire diagram, and one-click session setup cards">
</p>

### What "Verified" means

| Surface | How Arc verifies it |
|---------|---------------------|
| **Circuit lab** | SPICE simulation (ngspice or LTspice) agrees with the analytical derivation within 2%. |
| **Signals Studio** | An independent second solver agrees with the displayed quantity. |
| **Control Studio** | `python-control` evaluated the wired diagram directly with no omitted or simplified block. |
| **Saved problem** | Arc re-ran the same deterministic solver and reproduced the exact answer. |
| **Everything else** | Explicitly labeled **`Unchecked`** so you never mistake a fluent guess for a verified result. |

### What the checks catch

- **RLC overshoot mismatch:** an agent using forward Euler reports **11.963 V** on a 10 V series RLC step; ngspice measures **11.630 V**, so Arc flags a **2.8% mismatch** against the 2% limit instead of accepting it.
- **Transient stability:** critical clearing angle **79.53°** (catching single-`Pmax` shortcuts that miss by **~177°**).
- **Clearing time:** **CCT ≈ 0.3097 s** tied to Exp 6 data, rather than an unauthorized `ode45` run.
- **Two-area AGC:** primary droop **Δf ≈ −0.16 Hz**, **ΔP12 ≈ −45 MW**; integral AGC recenters frequency and load share.
- **Economic dispatch:** at **500 MW** demand, Unit 2 holds its **150 MW** limit with the constrained `λ` (not an unconstrained solve).

Read the full walkthrough in [`docs/ON_THE_HARNESS.md`](docs/ON_THE_HARNESS.md) and [`docs/DOMAIN_KERNEL_CAPABILITIES.md`](docs/DOMAIN_KERNEL_CAPABILITIES.md).

---

## Settings

Appearance, detected simulation engines, keyboard shortcuts, and local storage controls live in a flat, dedicated Settings workspace, separate from Agent setup.

<p align="center">
  <img src="docs/assets/readme/arc-settings.png" width="960" alt="Arc Settings page with a Measurements slate header showing local server health, solver readiness, and clean tabs for Appearance, Engines and Solvers, Shortcuts, Data and Storage, and About">
</p>

---

## Quick start

Arc is a **local lab you clone and run** (no desktop installer or PyPI package yet). It requires **Python 3.11+**, plus **Node** once to build `ui/dist` (CI uses Node 22). No AI assistant is required to use the UI.

```bash
git clone https://github.com/Vinayak-RZ/ARC.git
cd ARC
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
(cd ui && npm ci && npm run build)
electrical-engineer ui      # opens http://127.0.0.1:8765
```

On Windows PowerShell 5.1 (no `&&`), run the build line as separate commands: `cd ui`, `npm ci`, `npm run build`, `cd ..`. On Debian/Ubuntu, if `python -m venv` fails, install `python3-venv` or use `pip install --user -e ".[dev]"`.

If you prefer [uv](https://docs.astral.sh/uv/):

```bash
uv sync --extra dev
uv run electrical-engineer workflows
```

### Key CLI commands

```bash
electrical-engineer --help
electrical-engineer ui                                        # local workspace on 127.0.0.1:8765
EE_NO_BROWSER=1 EE_UI_PORT=8767 electrical-engineer ui        # custom port, headless
electrical-engineer run solve-circuit-problem
electrical-engineer mcp                                       # stdio MCP server for hosts
electrical-engineer hosts install --into path/to/homework --host all
electrical-engineer hosts doctor                              # inspect installed engines
electrical-engineer circuit import path/to/file.cir           # import .asc, .cir, .net, or .sp
electrical-engineer eval                                      # 60 gold tasks (31 circuits with --pack circuits)
```

> **About `eval`:** there are **60** gold tasks in `eval/gold/`, and **31** of them are circuits (`--pack circuits`). Circuit ground truths come from ngspice, so without ngspice installed only 6 of 31 circuit tasks pass.

### Optional simulation engines

```bash
# Linux: ngspice system binary + Python engine extras
sudo apt-get install -y ngspice libngspice0
pip install -e ".[engines,dev]"
```

On Windows and macOS, put `ngspice` on your `PATH`; if absent, Arc searches for an existing LTspice install (note: running circuits on LTspice itself has not yet been tested end-to-end on a real copy). Open **Settings → Engines &amp; Solvers** or **Agents** to see which engines Arc detected.

| Domain | Recipe | Engine |
|--------|--------|--------|
| RLC / netlist | `simulate-circuit` | ngspice + PySpice |
| Bode / step | `solve-control-problem` | `control` (python-control) |
| Block diagram to plant | `control-diagram-to-model` | compose blocks + `control` |
| Digital z-domain | `solve-digital-control-problem` | discrete TF / ZOH sample |
| Fault / load flow | `simulate-power-fault` | pandapower + sequence networks |
| Protection (study) | `study-protection-setting` | CT, pickup, distance zone math |
| Drives (UG intro) | `solve-drives-problem` | OSS DC / IM slip steady-state |

---

## Try these prompts

After connecting Cursor, Claude Code, Codex, or ChatGPT desktop over MCP (see **Agents** in the app or [`docs/hosts/README.md`](docs/hosts/README.md)), paste any homework prompt below and open `http://127.0.0.1:8765` to inspect the schematics, plots, and verified checks:

```text
Series RLC: 10 V step, R = 1 kΩ, L = 1 mH, C = 1 µF.
Plot capacitor voltage for the first 10 ms and explain the overdamped/underdamped case.
```

```text
Control tutorial: G(s) = 10/(s+1) in unity negative feedback with H = 1.
I need Bode plots and the step response, plus phase margin in plain words.
```

```text
Power systems assignment: LG fault on a 3-bus equivalent, Z1 = Z2 = 0.1 pu, Z0 = 0.3 pu.
Find fault current in pu and show bus voltages after the fault.
```

```text
Power systems lab: SMIB with H = 5, Pm = 0.9 pu, pre/fault/post Pmax 2.0 / 0.5 / 1.5 pu.
Find δ0, critical clearing angle, and critical clearing time for the given data.
```

```text
Three-unit economic dispatch: quadratic costs as in the assignment table, PD = 500 MW.
Dispatch with limits and show λ and each unit output; Unit 2 must respect its maximum.
```

```text
Two-area AGC: 100 MW load step in Area 1 at t = 1 s. Compare primary droop vs AGC (K = 0.3):
steady frequency, tie flow, and who carries the load at the end.
```

Host adapters: [`docs/hosts/README.md`](docs/hosts/README.md). **12 EE specialists** live in [`hosts/agents/`](hosts/agents/INDEX.md) (Cursor, Codex, or Claude spawns at most two on a large worksheet).

---

## How it works

```mermaid
sequenceDiagram
  participant H as You or coding assistant
  participant K as Arc
  participant P as Simulators
  participant UI as Local window
  H->>K: homework or circuit edit
  K->>P: run an allowed deterministic check
  P-->>K: verified number, or labeled unchecked
  K-->>UI: saved evidence and plots
  UI-->>H: live stage, formulas, and check status
```

- **81 named lab recipes.** The assistant picks an approved workflow (or proposes an allowed graph). Arc never invents an unvetted recipe in chat. [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md)
- **12 host-spawned specialists.** Specialist cards in [`hosts/agents/`](hosts/agents/INDEX.md) guide domain work. Arc itself never spawns child agents.
- **Engine-bound Visual Kit.** Kernel-backed golden figures (`smib_swing`, `agc_two_area`, `ed_lambda`, `pandapower`, `ngspice`, `python-control`) regenerate via `uv run python scripts/regenerate_visual_goldens.py` and verify via `uv run pytest -q tests/visual`. Open **Gallery** from search (`Ctrl K`) or `GET /api/visual-kit`.
- **Local by default.** Binds to `127.0.0.1` only. Your PDFs, notes, progress, and saved runs stay on your machine.

### Visual Kit goldens

| Figure | Golden path |
|--------|-------------|
| SMIB equal-area (pre/fault/post, A1, A2) | `artifacts/visual-goldens/swing/power.swing_equal_area.png` |
| Two-area AGC (f1, f2, P12) | `artifacts/visual-goldens/agc/power.agc_trace.png` |
| Economic dispatch IC curves | `artifacts/visual-goldens/ed/power.dispatch_curve.png` |
| Rotor swing animation | `artifacts/visual-goldens/swing/power.swing_animation.gif` |
| Pandapower one-line | `artifacts/visual-goldens/oneline/power.oneline_bus.png` |
| Control block diagram | `artifacts/visual-goldens/control/control.block_diagram.png` |

---

## Contributing and docs

Before sending a pull request, run `./scripts/validate.sh` (uses `uv`, plus `ngspice` for circuit tasks). For agents reading this repo: load [`skills/SKILL.md`](skills/SKILL.md) and [`docs/hosts/README.md`](docs/hosts/README.md), and never report a fluent number as verified.

| Doc | What it covers |
|-----|----------------|
| [`docs/ON_THE_HARNESS.md`](docs/ON_THE_HARNESS.md) | Plain-language guide to what Arc adds on top of a coding assistant |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Kernel, capabilities, and seams |
| [`docs/EXTENSIVE.md`](docs/EXTENSIVE.md) | Concepts, runtime path, and package breakdown |
| [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md) | Full catalog of 81 named recipes |
| [`docs/CANNOT_DO.md`](docs/CANNOT_DO.md) | Honest limitations and known gaps |
| [`docs/hosts/README.md`](docs/hosts/README.md) | Cursor, Claude Code, Codex, and ChatGPT desktop adapters |
| [`docs/studios/ADDING_A_STUDIO.md`](docs/studios/ADDING_A_STUDIO.md) | How to add or extend a studio |
| [`ui/src/explore/README.md`](ui/src/explore/README.md) | How to write an interactive lesson |
| [`knowledge/README.md`](knowledge/README.md) | Compiling UG method notes (`python scripts/check_knowledge_tree.py`) |
| [`desktop/README.md`](desktop/README.md) | Desktop wrapper for opening course folders beside Arc |
| [`docs/updates/README.md`](docs/updates/README.md) | Dated changelog and updates |

To build a release wheel containing recipes, host packs, and the built UI:

```bash
(cd ui && npm ci && npm run build)
uv run --with build python scripts/build_release_wheel.py
uv run python scripts/smoke_wheel_install.py
```

## License

Apache-2.0. See [`LICENSE`](LICENSE).
