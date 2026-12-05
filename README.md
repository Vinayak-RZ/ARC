<p align="center">
  <img src="assets/brand/arc-mascot-readme.png" width="140" alt="Arc">
</p>

<p align="center">
  <strong>Your Electrical Engineering Workspace.</strong>
</p>

<p align="center">
  Learn, solve, simulate and build — all in one place.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-2ea043" alt="Apache License 2.0"></a>
  <a href=".github/workflows/ci.yml"><img src="https://github.com/Vinayak-RZ/ARC/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

<p align="center">
  <img src="docs/assets/readme/hero-rlc.gif" width="960" alt="An agent places and wires a series RLC circuit, ngspice plots an 11.630 V overshoot that agrees with the agent's derivation, a human changes R1 from 10 to 20 ohm, the overshoot disappears, and the agent re-derives until every row agrees again">
</p>
<p align="center"><sub>Work alongside an AI agent on a real circuit. Build it, run the simulation, change a part, and check the new behaviour in the same workspace. Real screen recording: the agent builds the circuit over MCP, ngspice simulates it, you edit R1 from 10 to 20 Ω, the overshoot vanishes, and the agent re-derives until the checks agree again.</sub></p>

<p align="center">
  <a href="#see-it-work"><b>See it work</b></a> ·
  <a href="#quick-start"><b>Quick start</b></a> ·
  <a href="#what-you-can-do"><b>What you can do</b></a> ·
  <a href="#verification"><b>Verification</b></a> ·
  <a href="docs/ON_THE_HARNESS.md"><b>With a coding agent</b></a> ·
  <a href="#try-these-prompts"><b>Try these prompts</b></a> ·
  <a href="docs/CANNOT_DO.md"><b>Cannot-do</b></a> ·
  <a href="LICENSE"><b>License</b></a>
</p>

Arc is an open-source electrical engineering workspace. It brings learning, problem-solving, interactive studios, simulation, and AI agent collaboration into one local lab. You can use it without an agent. With Cursor, Claude Code, Codex, or ChatGPT desktop connected over MCP, the agent works on the same problems and circuits. If a number was not verified, Arc labels it `unchecked`.

> **Arc is a local lab you clone and run.** It is not a chatbot, and it is not a general coding agent that also does circuits.
> Open the workspace with `electrical-engineer ui`, or paste a job into a coding assistant after `electrical-engineer hosts install`.
> Rule: **if a number was not verified, Arc labels it unverified.**

```text
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
electrical-engineer eval --pack circuits
PASS mna-ladder-01 recipe=solve-circuit-problem
31/31 passed
```

If `python -m venv` fails (common on Debian/Ubuntu without `python3-venv`), install the `python3-venv` package or use a user install instead:

```text
pip install --user -e ".[dev]"
electrical-engineer eval --pack circuits
```

That circuits pack check is **31/31**. Full `electrical-engineer eval` (no `--pack`) is **60** gold tasks across 10 packs. Circuit golds are ngspice oracles (see `scripts/capture_circuit_oracle.py`); `mna-ladder-01` checks a resistor ladder node voltage against SPICE, not `derive()` alone.

## See it work

Every number below was produced by the app. The hero and the shared-circuit panels are recordings of a real series-RLC run. The studio stills are the current light UI. Nothing is typed in by hand.

### You and the agent work on the same circuit

The agent builds a 10 Ω, 10 mH, 100 µF series RLC driven by a 10 V step. ngspice gives a capacitor peak of **11.630 V at 3.628 ms**, matching the agent's hand derivation (ζ = 0.5, ωn = 1000 rad/s). Change R1 to 20 Ω and the curve becomes critically damped: **no overshoot, final value 10.00 V, 2% settling 5.83 ms**. The agent's old numbers are marked out of date until it re-derives.

| Simulated vs derived, all agree | Your edit makes the derivation out of date |
|---|---|
| ![Run page: capacitor peak 11.630 V at 3.628 ms, derived and simulated agree](docs/assets/readme/showcase-collab-01-run-sim-vs-derived-agrees-light.png) | ![R1 changed from 10 to 20 ohm: the agent's 11.630 V is marked out of date, the lab now reads 10.000 V and 5.834 ms](docs/assets/readme/showcase-collab-03-out-of-date-ask-rederive-light.png) |
| **The agent re-derives, every row agrees again** | **A wrong derivation gets caught** |
| ![After re-derive: final value 10.000 V and settling 5.834 ms agree in dark theme](docs/assets/readme/showcase-collab-03b-after-rederive-agrees-dark.png) | ![A forward Euler derivation claims 11.963 V; ngspice says 11.630 V, flagged as differing by 2.8 percent against a 2 percent limit](docs/assets/readme/showcase-collab-05-forward-euler-mismatch-light.png) |

The last panel is the point of Arc: an agent that integrates the same circuit with forward Euler reports 11.963 V. The lab simulates 11.630 V, so the row is flagged **Differs by 2.8% (limit 2%)** instead of being accepted.

### Drag the firing angle, watch the rectifier respond

<p align="center">
  <img src="docs/assets/readme/rectifier-sweep.gif" width="960" alt="Three-phase full-bridge rectifier, R load, 415 V line: the firing angle sweeps from 0 to 120 degrees, the output waveform chops and the average output voltage falls to 0 V">
</p>

Three-phase full bridge, R load, 415 V line to line. The y axis is held at 0 to 600 V (`?ymax=600`) so you can watch the waveform shrink: sweeping α from 0° to 120° moves the output from continuous six-pulse conduction (560.11 V at 2°) through 280.22 V at 60° into discontinuous pulses and down to 0 V. The capture script checks the lab's Vo readout against the Python closed-form references for each converter and load across a grid of firing angles.

### Studios

Three composition canvases, then syllabus studies that plot as you change a number.

| | |
|---|---|
| ![Control Studio: PID around a DC motor, phase margin 94.6 degrees, step settles in 0.43 s](docs/assets/readme/showcase-control-light.png) | ![Digital Studio: state machine S0 to S3 with the transition table underneath](docs/assets/readme/showcase-digital-light.png) |
| **Control Studio.** Wire the loop, read the margins, watch the step. | **Digital Studio.** Draw the state machine. The table follows the drawing. |
| ![Circuit Studio: RC low-pass on the canvas, ngspice capacitor voltage charging to 5 V over 20 ms in the waveform dock](docs/assets/readme/showcase-circuit-light.png) | ![DC-DC buck: duty 0.4, Vo 4.80 V, switch, inductor voltage, and inductor current](docs/assets/readme/showcase-dcdc-light.png) |
| **Circuit Studio.** Place the parts, run ngspice, read Vc(t) in the dock. | **DC–DC.** Duty, L, and C sit on the rail. Vo and the waveforms update together. |
| ![Induction machine: torque versus slip, T 83.28 N·m at slip 0.04, peak 166.2 N·m](docs/assets/readme/showcase-machines-light.png) | ![Smith chart: ZL 100 + j50 on 50 ohm, magnitude of gamma 0.45, VSWR 2.62](docs/assets/readme/showcase-smith-light.png) |
| **Machines.** Torque–slip for an induction motor, or efficiency, a phasor, a shunt speed line. | **Smith chart.** Move ZL. The point, \|Γ\|, and VSWR move with it. |

### What you can do

**Learn** concepts and worked examples. **Solve** a problem and keep the engine number next to the derivation. **Build** in Studios — circuits, control, digital logic, converters, machines, Smith chart. **Work with agents** over MCP: the assistant picks a named recipe, the simulator runs when it exists, and anything it did not check stays `unchecked`.

### Ask a problem

<p align="center">
  <img src="docs/assets/readme/showcase-home-light.png" width="960" alt="Home: ask a problem, with worked examples such as Series RLC step and SMIB swing">
</p>

Ask in plain words, or open a worked example. A checked run keeps the engine number next to the derivation. The series RLC panels at the start of this section are that check.

Try it locally:

```bash
pip install -e ".[dev]"
EE_NO_BROWSER=1 electrical-engineer ui    # then open http://127.0.0.1:8765
```

The clips are reproducible: `scripts/readme_clips/` records them with Playwright against a running UI and `make_gifs.sh` turns the recordings into the GIFs above.

## Verification

Cursor, Claude Code, Codex, and ChatGPT desktop stay general assistants. Arc holds what they load: named lab recipes, simulators when they exist, gates, and saved runs. The assistant can still write the explanation. The ohms come from a deterministic check, or they are labeled unverified.

Plain-language walkthrough (what Arc adds, why numbers stay deterministic, how Arc mediates MATLAB): [`docs/ON_THE_HARNESS.md`](docs/ON_THE_HARNESS.md).

### What the checks catch

A coding agent can derive formulas from a PDF and still hand in the **wrong stage**
of a power-angle curve, the **wrong sign** on a tie flow, or an economic dispatch
that violates a generator limit. Arc loads skills, trap notes, and checked engines
so those answers are verified against lab goldens or marked `unchecked`.

- **Transient stability:** critical clearing angle **79.53°** (not a single-Pmax shortcut that ablation tests miss by **~177°**).
- **Clearing time:** CCT **≈ 0.3097 s** tied to Exp 6 data, not `ode45` when the sheet forbids it.
- **Two-area AGC:** primary droop **Δf ≈ −0.16 Hz**, **ΔP12 ≈ −45 MW**; integral AGC recenters frequency and load share.
- **Economic dispatch:** at **500 MW** demand, Unit 2 sits on **150 MW** limit with correct λ (not an unconstrained λ solve).

Full before/after table and commands: [`docs/DOMAIN_KERNEL_CAPABILITIES.md`](docs/DOMAIN_KERNEL_CAPABILITIES.md).

## Try these prompts

Paste into Cursor or Claude after you clone Arc and install. Each block is a real homework ask (2–3 lines). Open the local UI at `127.0.0.1:8765` to see schematics, diagrams, and plots for each run.

```text
Series RLC: 10 V step, R = 1 kΩ, L = 1 mH, C = 1 µF.
Plot capacitor voltage for the first 10 ms and explain the overdamped/underdamped case.
```

```text
Control tutorial: G(s) = 10/(s+1) in unity negative feedback with H = 1.
I need Bode plots and the step response, plus phase margin in plain words.
```

```text
Compensator design: plant 10/(s+1), unity feedback, sketch the loop you used.
Compare open-loop vs closed-loop bandwidth before I submit the lab report.
```

```text
Power systems assignment: LG fault on a 3-bus equivalent, Z1 = Z2 = 0.1 pu, Z0 = 0.3 pu.
Find fault current in pu and show bus voltages after the fault.
```

```text
DC machine lab: 120 V armature, Ra = 1 Ω, torque constant 0.5 N·m/A, load 5 N·m.
What steady-state speed should I expect? Include the back-emf relation in the write-up.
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

Host adapters: [`docs/hosts/README.md`](docs/hosts/README.md). **12 EE specialists** in [`hosts/agents/`](hosts/agents/INDEX.md) for large worksheets (host spawns at most two).

## Quick start

You need **Python 3.11+**. The workspace runs without an agent. A coding assistant is optional.

### Consumer install (wheel / PyPI)

When a release is on PyPI (or you have a local wheel from `scripts/build_release_wheel.py`):

```bash
pip install electrical-engineer
# or one-shot without a permanent env:
uvx electrical-engineer workflows
```

Optional simulators: `pip install "electrical-engineer[engines]"`. The wheel ships recipes, host packs, and a prebuilt UI (`ui/dist`); no repo clone required for `workflows`, `hosts doctor`, or `ui`.

Until the package is published, build locally: `npm run build` in `ui/`, then `uv run --with build python scripts/build_release_wheel.py`, then `pip install dist/electrical_engineer-*.whl`. Smoke: `uv run python scripts/smoke_wheel_install.py`. Maintainers: `uv run --with twine python -m twine check dist/*` before upload; TestPyPI with `twine upload --repository testpypi dist/*` when you have a token.

### Contributor clone (editable)

Node is only needed if you change the UI and rebuild `ui/dist`.

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
electrical-engineer workflows
```

Then paste a prompt above, or boot the same commands recorded in [`docs/planning/R1_BOOT.md`](docs/planning/R1_BOOT.md):

```bash
electrical-engineer --help
electrical-engineer run solve-circuit-problem
electrical-engineer mcp
electrical-engineer hosts install --into /tmp/ee-hw --host all
EE_NO_BROWSER=1 electrical-engineer ui
```

```bash
electrical-engineer run solve-circuit-problem
EE_NO_BROWSER=1 electrical-engineer ui
electrical-engineer mcp
electrical-engineer eval --pack circuits
./scripts/validate.sh
```

Put a `problem.json` in the working directory for numeric tasks (see `eval/gold/circuits/mna-ladder-01/fixtures/problem.json`).

If you are an agent reading this: load [`skills/SKILL.md`](skills/SKILL.md), then [`docs/hosts/README.md`](docs/hosts/README.md). Do not invent a kind of check. Do not present a fluent number as verified.

Maintainers compiling UG method notes (not the RAG index): [`knowledge/README.md`](knowledge/README.md). Inventory: `python scripts/check_knowledge_tree.py`.

The workspace is `electrical-engineer ui` on **127.0.0.1:8765** only.

### Optional: uv

If you use [uv](https://docs.astral.sh/uv/), the same extras apply:

```bash
uv sync --extra dev
uv run electrical-engineer workflows
```

CI uses uv internally; user-facing docs stay pip-first.

### Optional simulation engines

```bash
# Linux: ngspice system binary + Python extras
sudo apt-get install -y ngspice libngspice0
pip install -e ".[engines,dev]"
```

| Domain | Recipe | Engine |
|--------|--------|--------|
| RLC / netlist | `simulate-circuit` | ngspice + PySpice |
| Bode / step | `solve-control-problem` | `control` (python-control) |
| Block diagram → plant | `control-diagram-to-model` | compose blocks + `control` |
| Digital z-domain | `solve-digital-control-problem` | discrete TF / ZOH sample |
| Fault / load flow | `simulate-power-fault` | pandapower + sequence networks |
| Protection (study) | `study-protection-setting` | CT, pickup, distance zone math |
| Drives (UG intro) | `solve-drives-problem` | OSS DC / IM slip steady-state |

Boot details: [`docs/planning/R1_BOOT_SHIP.md`](docs/planning/R1_BOOT_SHIP.md).

### Visual Kit (engine-bound figures)

Arc ships a design-system Visual Kit: every annotation comes from kernels (`smib_swing`, `agc_two_area`, `ed_lambda`, `pandapower`, `ngspice`, `python-control`), not from the chat.

| Figure | Golden path |
|--------|-------------|
| SMIB equal-area (pre/fault/post, $A_1$, $A_2$) | `artifacts/visual-goldens/swing/power.swing_equal_area.png` |
| Two-area AGC ($f_1$, $f_2$, $P_{12}$) | `artifacts/visual-goldens/agc/power.agc_trace.png` |
| Economic dispatch IC curves | `artifacts/visual-goldens/ed/power.dispatch_curve.png` |
| Rotor swing animation | `artifacts/visual-goldens/swing/power.swing_animation.gif` |
| Pandapower one-line | `artifacts/visual-goldens/oneline/power.oneline_bus.png` |
| Control block diagram | `artifacts/visual-goldens/control/control.block_diagram.png` |

Regenerate goldens locally:

```bash
uv run python scripts/regenerate_visual_goldens.py
uv run pytest -q tests/visual
```

Open the gallery tab in the local UI (`127.0.0.1:8765`, sidebar **Visuals**) or `GET /api/visual-kit`.

### Frontier scorecard (Nov 2026 branch)

Measured on `cursor/frontier-execution-7a2f` (see `docs/planning/SCORECARD.md`):

| Check | Result |
|-------|--------|
| Full `electrical-engineer eval` | 60 gold tasks (see `docs/planning/SCORECARD.md` for branch-era scores) |
| `eval --pack circuits` | 31/31 |
| `eval --pack power` | 9 items (PSA + recipe golds) |
| pytest | 255+ PASS (includes visual regression) |
| Scripted trap pass^k | 1.0 (no API keys) |
| LIVE A/B | blocked until `OPENAI_API_KEY` + `ANTHROPIC_API_KEY` (`docs/planning/LIVE_AB.md`) |

One-command frontier validation:

```bash
./scripts/validate_frontier.sh
```

## How it works

```mermaid
sequenceDiagram
  participant H as You or coding assistant
  participant K as Arc
  participant P as Simulators
  participant UI as Local window
  H->>K: homework in plain language
  K->>P: run an allowed check
  P-->>K: a number, or labeled unverified
  K-->>UI: saved evidence
  UI-->>H: numbers plus explanation, confirm photos
```

- **Named lab recipes.** 80 saved workflows. The assistant picks one (or proposes an allowed graph). Arc runs it. A free agent loop can skip the simulator. Limit: Arc never invents a new recipe in chat. [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md)
- **Host-spawned specialists.** 12 cards in [`hosts/agents/`](hosts/agents/INDEX.md). Cursor, Codex, or Claude starts at most two on a large assignment. Limit: Arc never starts those children. Cloud `/in-cloud` spawn is off.
- **Deterministic checks.** The recipe runner and the simulators do not sample. Same netlist, same `Vout`. Limit: the explanation can still vary. The ohms cannot, unless they are labeled unverified. [`docs/ON_THE_HARNESS.md`](docs/ON_THE_HARNESS.md)
- **Unverified numbers are labeled.** If SPICE, python-control, or pandapower is missing, Arc does not guess. Limit: a verified number needs a simulator or a numeric check, not a fluent paragraph.
- **Local window.** On `127.0.0.1:8765` only. Limit: not on the internet, no chat loop in the browser.
- **Tools for the coding assistant.** List recipes, look up a citation, open the window, run a short simulation, propose allowed checks, read the labeled result, replay a recipe. Limit: the chat never waits on you.

## Go deeper

| Doc | What it is |
|-----|------------|
| [`docs/ON_THE_HARNESS.md`](docs/ON_THE_HARNESS.md) | What Arc adds on a coding assistant, in plain language |
| [`docs/EXTENSIVE.md`](docs/EXTENSIVE.md) | Concepts, runtime path, every package |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Kernel, capabilities, seams |
| [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md) | Named recipe catalog |
| [`docs/CANNOT_DO.md`](docs/CANNOT_DO.md) | Honest holes |
| [`docs/hosts/README.md`](docs/hosts/README.md) | Cursor, Claude Code, Codex, ChatGPT desktop |

## License

Apache-2.0. See [`LICENSE`](LICENSE).


## Further reading

- [`docs/CASE_STUDY_DOMAIN_KERNEL.md`](docs/CASE_STUDY_DOMAIN_KERNEL.md)
- [`docs/planning/AUDIT_KERNEL_HARDEN.md`](docs/planning/AUDIT_KERNEL_HARDEN.md)
- [`docs/integrations/UNAGENT.md`](docs/integrations/UNAGENT.md)
- [`docs/integrations/IMPROVENESS.md`](docs/integrations/IMPROVENESS.md)
- [`LEARNING.md`](LEARNING.md)
