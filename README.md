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
  <a href="#studios"><b>Studios</b></a> ·
  <a href="#the-revision-map"><b>Revision map</b></a> ·
  <a href="#quick-start"><b>Quick start</b></a> ·
  <a href="#what-you-can-do"><b>What you can do</b></a> ·
  <a href="#verification"><b>Verification</b></a> ·
  <a href="docs/ON_THE_HARNESS.md"><b>With a coding agent</b></a> ·
  <a href="#try-these-prompts"><b>Try these prompts</b></a> ·
  <a href="docs/CANNOT_DO.md"><b>Cannot-do</b></a> ·
  <a href="LICENSE"><b>License</b></a>
</p>

Arc is an open-source electrical engineering workspace. It brings learning, problem-solving, interactive studios, simulation, and AI agent collaboration into one local lab. You can use it without an agent. With Cursor, Claude Code, Codex, or ChatGPT desktop connected over MCP, the agent works on the same problems and circuits. If a number was not verified, Arc labels it `unchecked`.

> **Arc is a local lab you clone and run.** There is no desktop installer yet. It is not a chatbot, and it is not a general coding agent that also does circuits.
> Open the workspace with `electrical-engineer ui`, or paste a job into a coding assistant after `electrical-engineer hosts install`.
> Rule: **if a number was not verified, Arc labels it unverified.**

```text
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
cd ui && npm ci && npm run build && cd ..   # once, needs Node (CI uses 22)
electrical-engineer ui      # opens http://127.0.0.1:8765
```

If `python -m venv` fails (common on Debian/Ubuntu without `python3-venv`), install the `python3-venv` package or use a user install instead: `pip install --user -e ".[dev]"`.

To check the engines against known answers, run `electrical-engineer eval` from the clone. It has **60** tasks, and **31** of them are circuits (`--pack circuits`). The circuit answers come from ngspice, so without ngspice installed most circuit tasks fail: 6 of 31 pass.

## See it work

Every number below was produced by the app. The GIFs are screen recordings of the local UI with a pointer overlay, and the stills are captures. Nothing is typed in by hand. Most were made between 17 November and 21 December 2026, so a menu or a sidebar may look a little different now.

### Studios

Under **Studios** there are four large studios for building things (Circuit, Control, Digital, Signals) and a set of small ones for one topic each.

<p align="center">
  <img src="docs/assets/readme/digital-studio-tour.gif" width="900" alt="Digital Studio: a Moore sequence detector switches to its three-state Mealy form, then the view changes to Logic and timing with a static-1 hazard glitch on F, then to Sequential timing with a ripple counter and a setup and hold window">
</p>
<p align="center"><sub><b>Digital Studio in one pass.</b> State machine (the 101 detector: Moore, then its 3-state Mealy form), Logic &amp; timing (a static-1 hazard), Sequential timing (a ripple counter, then a setup/hold window). One toolbar, one set of examples per view.</sub></p>

#### Digital Studio

| | |
|---|---|
| ![Digital Studio, State machine view: the 101 sequence detector as a Mealy machine with three states S0 to S2, its state table, D flip-flop equations and a simulation waveform](docs/assets/readme/digital-state-machine-mealy-light.png) | ![Digital Studio, Logic and timing view: F = AB' + BC glitches for 2 ns when B falls; critical delay 6 ns, fmax 166.7 MHz](docs/assets/readme/digital-logic-hazard-light.png) |
| **State machine.** Draw states and transitions. The table, the D-flip-flop equations (rendered maths) and the waveform follow the drawing. Moore and Mealy are one click apart. | **Logic &amp; timing.** F = AB' + BC glitches for 2 ns when B falls. Critical delay 6 ns, f<sub>max</sub> 166.7 MHz. The Hazards tab adds the consensus term that removes it. |
| ![Digital Studio, Sequential timing: ripple versus synchronous 3-bit counter. Ripple needs 8.5 ns minimum period and glitches the decoder once; synchronous needs 4.5 ns and has no glitch](docs/assets/readme/digital-ripple-vs-sync-light.png) | ![Digital Studio, FSM Timing tab at 250 MHz: the D1 slack bar is red at minus 0.7 ns, hold slack plus 0.6 ns, maximum clock 212.8 MHz](docs/assets/readme/digital-fsm-timing-250mhz-light.png) |
| **Sequential timing.** Ripple vs synchronous 3-bit counter, same parameters: 8.5 ns vs 4.5 ns minimum period, and one DEC glitch on the ripple side only. | **FSM timing.** Push f<sub>clk</sub> to 250 MHz and the D1 slack bar turns red at &minus;0.7 ns. The detector tops out at 212.8 MHz. |

<table>
<tr>
<td width="50%"><img src="docs/assets/readme/digital-setup-hold-drag.gif" alt="Setup and hold window: Reset D clears the X on Q2, then dragging the D2 edge into the red window makes Q2 go X again"></td>
<td width="50%"><img src="docs/assets/readme/digital-ripple-slow-motion.gif" alt="Slow motion on the 3-bit counters: the clock edge ripples through T0, T1 and T2 one after another while the synchronous counter updates together"></td>
</tr>
<tr>
<td><b>Drag D into the window.</b> Setup slack +4.2 ns, hold +1.5 ns, window &minus;0.8 to +0.5 ns. Put the D2 edge inside it and Q2 goes X. Reset D brings it back.</td>
<td><b>Slow motion.</b> The ripple counter's flip-flops light one after another; the synchronous one changes on the same edge.</td>
</tr>
<tr>
<td colspan="2"><img src="docs/assets/readme/digital-fsm-timing-slack.gif" alt="FSM Timing tab: dragging the clock frequency slider from 100 MHz to 500 MHz turns the D1 slack bar red at minus 2.7 ns"></td>
</tr>
<tr>
<td colspan="2"><b>Slack follows the clock.</b> D1 has +5.3 ns of slack at 100 MHz. Drag f<sub>clk</sub> to 500 MHz (T = 2 ns) and it reads &minus;2.7 ns, and the failing equation turns red.</td>
</tr>
</table>

#### Control Studio

<p align="center">
  <img src="docs/assets/readme/control-studio-tuning.gif" width="900" alt="Control Studio: Kp of a PID around a DC motor changes from 50 to 10 and the loop is simulated again; the step response now overshoots 24 percent, then the Root locus, Nyquist and Bode tabs are shown and Bode is expanded">
</p>
<p align="center"><sub><b>Retune and re-read.</b> Kp 50 &rarr; 10 on a PID around a DC motor: phase margin 94.6&deg; &rarr; 46.6&deg;, overshoot 1.6% &rarr; 24%, settling 0.43 s &rarr; 4.34 s. Then Root locus, Nyquist and Bode for the same loop.</sub></p>

| | |
|---|---|
| ![Control Studio: a Step, Sum, PID, DC motor, Scope loop; phase margin 94.6 degrees, gain crossover 8.735 rad/s, step settles in 0.43 s with 1.6 percent overshoot](docs/assets/readme/control-pid-dc-motor-light.png) | ![Control Studio expanded Bode plot of a lead-compensated loop: gain crossover 4.78 rad/s, phase margin 53.5 degrees](docs/assets/readme/control-bode-expanded-light.png) |
| **Wire the loop, read the margins.** Phase margin 94.6&deg;, gain crossover 8.735 rad/s; the step settles in 0.43 s. | **Expand any plot.** Lead compensator: &omega;<sub>gc</sub> = 4.78 rad/s, phase margin 53.5&deg;. |

**Live tuning.** Simulate gives the numbers in about 0.1 s, and each plot is drawn when you open it. Turn on **Live** in the toolbar and the gains get sliders: Kp, Ki and Kd of a PID, or k of a gain. The results follow each change, and one Undo takes back a whole drag. Live is off until you choose it.

#### Signals Studio

<p align="center">
  <img src="docs/assets/readme/signals-studio-tour.gif" width="880" alt="Signals Studio: a rectangular pulse convolves with an exponential as t slides, then the Sampling view shows a 3 hertz tone aliasing at a 4 hertz sample rate and Oversample fixes it, then Fourier series with the harmonic count raised">
</p>
<p align="center"><sub><b>One idea at a time.</b> Convolution slides; Sampling shows a 3 Hz tone sampled at 4 Hz appearing as 1 Hz until Oversample &times;5 (15 Hz) restores it; Fourier series adds harmonics to a square wave.</sub></p>

| | |
|---|---|
| ![Signals Studio, Fourier transform of a unit rectangle: the pulse, its sinc-shaped spectrum and its phase, with energy 0.9992 marked Verified](ui/public/studio-previews/signals.png) | ![Signals Studio sampling: a 3 hertz cosine sampled at 4 hertz does not meet Nyquist; apparent frequency 1 hertz](docs/assets/readme/signals-sampling-aliasing-light.png) |
| **Fourier transform.** A unit rectangle and its spectrum. Move the cursors to read values, and save the setup as a workspace. | **Sampling.** 3 Hz at f<sub>s</sub> = 4 Hz fails Nyquist; the spectral copy lands at 1 Hz. |

Each readout carries a chip: **Verified** when a second solver agrees, **Unchecked** otherwise. There are eight views: Convolution, Fourier series, Fourier transform, Laplace / s-plane (drag poles and zeros), Sampling, Filters, Discrete-time and LTI system.

#### Circuit Studio

<p align="center">
  <img src="docs/assets/readme/circuit-studio-rlc-light.png" width="900" alt="Circuit Studio: series RLC with a 10 V step; ngspice capacitor voltage peaks at 11.630 V at 3.628 ms, overshoot 16.30 percent">
</p>
<p align="center"><sub><b>Place and wire parts, run ngspice, read the waveform.</b> V(c) peaks at 11.630 V at 3.628 ms, overshoot 16.30%.</sub></p>

Circuit Studio is Arc's own screen in front of a real SPICE program: ngspice, or the copy of LTspice you already have when ngspice is not installed. Arc will not grow a circuit simulator of its own. Without either program the studio still draws, and it says that it could not simulate. (A small built-in solver works out the textbook answer that SPICE is compared with. Its limits are under `CD-MNA` in [`docs/CANNOT_DO.md`](docs/CANNOT_DO.md).)

You can bring in a circuit made in LTspice or ngspice (`.asc`, `.cir`, `.net` or `.sp`) from the "..." menu, or with `electrical-engineer circuit import FILE`. Running circuits on LTspice itself has not been tried on a real copy yet.

#### Small studios

Machines, a power line, the Smith chart, bridges, meters and circuit studies share one kind of page: plain names, units, a slider for every value, a drawing, and links to the matching lesson and practice question. Their numbers come from the usual formulas and are not checked a second way. The page says so. DC to DC converters, rectifiers and inverters have a page each, where you type the values and read the waveforms.

#### Dark theme

| | |
|---|---|
| ![Digital Studio in dark theme: setup and hold window with Q2 at X](docs/assets/readme/digital-setup-hold-dark.png) | ![Control Studio in dark theme: PID around a DC motor with step response and Bode](docs/assets/readme/control-pid-dc-motor-dark.png) |

### Learn by dragging

<p align="center">
  <img src="docs/assets/readme/lesson-rectifier-light.png" width="900" alt="A lesson on controlled rectifiers: drag a dot through the supply cycle and the circuit beside it shows which two thyristors carry the current">
</p>

**44 short lessons** under **Learn, Explore**, from Kirchhoff's laws to PWM inverters. Home shows four of them, and they change every day. Each asks three or four questions and gives you one or two things to move and a goal to reach. The maths is one click away when you want it. A lesson leads on to questions for you to work out on paper.

| | |
|---|---|
| ![A lesson on the node method: guess the voltage of a point, and arrows show how much current flows in and out](docs/assets/readme/lesson-node-light.png) | ![A practice question on a node voltage: the answer was 1000 times too large, and Arc says the digits are right and the size is not](docs/assets/readme/practise-light.png) |
| **Guess the node voltage** until what flows in flows out. That is the node method. | **Practise** has 71 kinds of question with new numbers each time. A wrong answer gets a hint about the slip, worked out from your number and not by an AI. |

A question that went wrong waits under **To try again** until a new one is right first time. Home brings back unfinished lessons and these questions under **Continue working**. This memory stays in your browser, on your computer.

Before an exam, most course pages give you two things to print: a **formula sheet**, and a **practice paper** of six mixed questions with the answers on the last page. Every paper has a number, so a friend can open the same one.

### The revision map

53 topics from nine areas, and what each one builds on. Every topic has its formulas, at least one lesson and at least one kind of practice question. There are four views of the same data:

- **Roadmap** (the first one you see): numbered stages down the page, with a lesson to try beside each stage.
- **Board**: every topic on one page, in three columns.
- **Map**: topics as nodes, and what they need as arrows.
- **Outline**: a plain list by semester.

A phone offers the Roadmap and the Outline.

<p align="center">
  <img src="docs/images/revision-map/view-board.png" width="900" alt="Revision map, Board view: topics in framed groups under Foundations, Core and Applied">
</p>
<p align="center">
  <img src="docs/assets/readme/revision-map-path.gif" width="900" alt="Revision map, Map view: jump to the Control area, open PID and compensation to see its formulas, then Revise what this needs lists the 11 concepts to review in order">
</p>
<p align="center"><sub><b>What do I need to know first?</b> In the Map view, open <i>PID and compensation</i> for its formulas and its watch-outs. <i>Revise what this needs</i> then gives the 11 topics to review, earliest first, about 11 minutes.</sub></p>

### Help where the maths gets dense

Parameter groups and result panels in the Digital, Control, Signals and Circuit studios have a **?** button. It opens a short dialog: what each value is, and what happens when you raise or lower it.

<p align="center">
  <img src="docs/assets/readme/digital-help-dialog-light.png" width="900" alt="Help dialog over Digital Studio titled Flip-flop timing, explaining clock-to-Q delay, setup time and hold time, each with what raising or lowering it does">
</p>

### You and the agent work on the same circuit

The recording at the top of this page is this run. The agent builds a 10 &Omega;, 10 mH, 100 &micro;F series RLC driven by a 10 V step. ngspice gives a capacitor peak of **11.630 V at 3.628 ms**, matching the agent's hand derivation (&zeta; = 0.5, &omega;<sub>n</sub> = 1000 rad/s). Change R1 to 20 &Omega; and the curve becomes critically damped: **no overshoot, final value 10.00 V, 2% settling 5.83 ms**. The agent's old numbers are marked out of date until it re-derives.

| Simulated vs derived, all agree | Your edit makes the derivation out of date |
|---|---|
| ![Run page: capacitor peak 11.630 V at 3.628 ms, derived and simulated agree](docs/assets/readme/showcase-collab-01-run-sim-vs-derived-agrees-light.png) | ![R1 changed from 10 to 20 ohm: the agent's 11.630 V is marked out of date, the lab now reads 10.000 V and 5.834 ms](docs/assets/readme/showcase-collab-03-out-of-date-ask-rederive-light.png) |
| **The agent re-derives, every row agrees again** | **A wrong derivation gets caught** |
| ![After re-derive: final value 10.000 V and settling 5.834 ms agree in dark theme](docs/assets/readme/showcase-collab-03b-after-rederive-agrees-dark.png) | ![A forward Euler derivation claims 11.963 V; ngspice says 11.630 V, flagged as differing by 2.8 percent against a 2 percent limit](docs/assets/readme/showcase-collab-05-forward-euler-mismatch-light.png) |

The last panel is the point of Arc: an agent that integrates the same circuit with forward Euler reports 11.963 V. The lab simulates 11.630 V, so the row is flagged **Differs by 2.8% (limit 2%)** instead of being accepted.

### Drag the firing angle, watch the rectifier respond

<p align="center">
  <img src="docs/assets/readme/rectifier-sweep.gif" width="900" alt="Three-phase full-bridge rectifier, R load, 415 V line: the firing angle sweeps from 0 to 120 degrees, the output waveform chops and the average output voltage falls to 0 V">
</p>

Three-phase full bridge, R load, 415 V line to line. The y axis is held at 0 to 600 V (`?ymax=600`) so you can watch the waveform shrink: sweeping &alpha; from 0&deg; to 120&deg; moves the output from continuous six-pulse conduction (560.11 V at 2&deg;) through 280.22 V at 60&deg; into discontinuous pulses and down to 0 V. The capture script checks the lab's Vo readout against the Python closed-form references for each converter and load across a grid of firing angles.

### What you can do

- **Learn**: lessons by dragging, course notes, the revision map, a formula sheet for each course, and a practice paper where there are enough questions.
- **Practise**: questions with new numbers each time, and a hint when the answer is wrong.
- **Solve with your own numbers**: 36 kinds of problem. The answer appears as you type, and saving it shows the working. No AI is needed.
- **Build and simulate** in the studios: circuits, control loops, digital logic, signals, converters, machines.
- **Go back to a problem**: change its values and run it again. Circuits are drawn with their values on the parts, and the Figures tab shows only when there is a figure.
- **Search** lessons, formulas and problems with Ctrl K.
- **Work with an agent** over MCP. It picks a named recipe, the simulator runs when there is one, and anything Arc did not check stays `unchecked`.

Home has buttons for **Practise** and **Solve with your own numbers**, and four worked examples to open. It has no box for typing a problem in words. For that, connect a coding assistant.

The hero and rectifier clips are reproducible with `scripts/readme_clips/` (Playwright plus `make_gifs.sh`). The studio stills and GIFs on this page come from `scripts/capture_readme_media.mjs`, run against a local UI from `ui/`.

## Verification

What **Verified** means depends on the page:

- **Circuit lab:** SPICE and the hand derivation agree within 2%.
- **Signals Studio:** a second solver agrees with the number.
- **Control Studio:** python-control computed the diagram with no block left out or simplified.
- **A saved problem:** Arc ran the same solver again and got the same answer. That catches a changed file, not a wrong formula.

Everything else says **Unchecked**.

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

Paste into Cursor or Claude after you clone Arc and install. Each block is a homework question (2–3 lines). Open the local UI at `127.0.0.1:8765` to see schematics, diagrams, and plots for each run.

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

There is **no desktop installer** and **no PyPI release** yet. Clone the repository and install from the clone. Once there is a release, `pip install electrical-engineer` or `uvx electrical-engineer workflows` will be enough.

### Install from a clone

You need Node once, to build the page into `ui/dist`, and again only when you change the UI.

```bash
git clone https://github.com/Vinayak-RZ/ARC.git
cd ARC
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
(cd ui && npm ci && npm run build)
electrical-engineer ui
```

In Windows PowerShell 5.1, which has no `&&`, run the build line as separate commands: `cd ui`, `npm ci`, `npm run build`, `cd ..`.

Then paste a prompt above, or run the same commands recorded in [`docs/planning/R1_BOOT.md`](docs/planning/R1_BOOT.md):

```bash
electrical-engineer --help
electrical-engineer run solve-circuit-problem
electrical-engineer mcp
electrical-engineer hosts install --into path/to/your/homework --host all
EE_NO_BROWSER=1 electrical-engineer ui
```

Put a `problem.json` in the working directory for numeric tasks (see `eval/gold/circuits/mna-ladder-01/fixtures/problem.json`).

If you are an agent reading this: load [`skills/SKILL.md`](skills/SKILL.md), then [`docs/hosts/README.md`](docs/hosts/README.md). Do not invent a kind of check. Do not present a fluent number as verified.

Maintainers compiling UG method notes (not the RAG index): [`knowledge/README.md`](knowledge/README.md). Inventory: `python scripts/check_knowledge_tree.py`.

The workspace is `electrical-engineer ui` on **127.0.0.1:8765** only. Before you send a change, run `./scripts/validate.sh`. It needs `uv`, and ngspice for the circuit answers.

### Build a wheel

For maintainers. The wheel holds the recipes, the host packs and the built page.

```bash
(cd ui && npm ci && npm run build)
uv run --with build python scripts/build_release_wheel.py
uv run python scripts/smoke_wheel_install.py
```

To open your own course folder and read its PDFs beside Arc, use the desktop app: [`desktop/README.md`](desktop/README.md).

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

On Windows and macOS, install ngspice so that `ngspice` is on your PATH. If it is not there, Arc looks for a copy of LTspice. The setup guide on Home shows which engines Arc found.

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

Open **Gallery** from the search box (Ctrl K) in the local UI, or `GET /api/visual-kit`.

The measurements of the November 2026 branch are in [`docs/planning/SCORECARD.md`](docs/planning/SCORECARD.md).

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

- **Named lab recipes.** 81 saved workflows. The assistant picks one (or proposes an allowed graph). Arc runs it. A free agent loop can skip the simulator. Limit: Arc never invents a new recipe in chat. [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md)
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
| [`docs/updates/README.md`](docs/updates/README.md) | What changed, by date |
| [`docs/studios/ADDING_A_STUDIO.md`](docs/studios/ADDING_A_STUDIO.md) | How to add or extend a studio |
| [`ui/src/explore/README.md`](ui/src/explore/README.md) | How to write a lesson |
| `landing/` | A page for the future desktop app, which does not exist yet. Arrives in its own pull request |
| `design-versions/` | Three looks for the workspace, to compare. Arrives in its own pull request |

## License

Apache-2.0. See [`LICENSE`](LICENSE).

## Further reading

- [`docs/CASE_STUDY_DOMAIN_KERNEL.md`](docs/CASE_STUDY_DOMAIN_KERNEL.md)
- [`docs/planning/AUDIT_KERNEL_HARDEN.md`](docs/planning/AUDIT_KERNEL_HARDEN.md)
- [`docs/integrations/UNAGENT.md`](docs/integrations/UNAGENT.md)
- [`docs/integrations/IMPROVENESS.md`](docs/integrations/IMPROVENESS.md)
- [`LEARNING.md`](LEARNING.md)
