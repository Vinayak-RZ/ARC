# Plans: Measurements Studio (#83) and Power one-line Studio (#82)

Status: a first version of both topics exists as study pages. The full studios are not started.
Sizes: S is a small pull request, M is medium, L is large.

## Rules for both

- Plain words. Drag first, type second. Few controls on screen at once.
- A number is **Verified** only when an independent solver agrees. Otherwise it is **Unchecked**.
- Everything works with no AI agent connected and without pandapower installed.
- The studio's numbers come from the Python solvers, with no second copy of the maths in the page.
- Each studio follows `docs/studios/ADDING_A_STUDIO.md`: a package, its routes, a page under
  `ui/src/slots/`, one line in the registry and a card in the catalogue.
- Saved work and undo use the shared `SessionStore`. The checking pattern to copy is
  `signals_studio/check.py`, from the Signals Studio rebuild (#101). Land that on main first.

## What the first version covers

| Topic | Done |
|---|---|
| All study pages | Plain names, units, a slider for every value, clear drawings, lesson and practice links |
| Power | Two-bus load flow solved exactly, with line loss. It says so when the voltage collapses |
| Bridges | Wheatstone, Kelvin (matched arms), Maxwell, Hay and Schering. Hay and Schering corrected |
| Meters | Ammeter shunt and voltmeter multiplier |
| Solver used by later slices | The per-unit base change is corrected |

---

## Measurements Studio (#83)

### What is left

| "Done when" | Now | Left |
|---|---|---|
| One studio for bridges and meters | Two separate pages | Merge them |
| Null and range moves change the picture live | Sliders update the answer at balance | A bridge that can be out of balance, with a live detector |
| Verified answers use the real solvers | Meters use the shared solver. Bridge formulas sit in the study page's own simulator | One bridge solver, and a visible Verified or Unchecked label |

### Step 0: one copy of the bridge maths (S)

Add Hay and Kelvin to `bridge_balance` in `engines/solvers/measurements.py`. Make
`simulators/bridge.py` call it. No answer on the page should change.

### First slice (M)

**What the student sees.** A bridge holds a mystery part. The student drags two knobs. The detector
needle and a dot on a small plane both move towards zero. At the null, the value is revealed.
A Meter tab lets them drag the range while the shunt or multiplier redraws.

**Bridges included.** Wheatstone, Maxwell, Hay and Schering, which share one four-arm shape. Kelvin
stays on the present page until its own slice. Old links to the two pages open the new studio.

**Saved state**

    mode:   bridge or meter
    bridge: kind, source (volts, frequency), unknown (r, l, c),
            knobs (r1, r2, r3, r4, c1, c2, c4)
    meter:  kind, coil resistance, full-scale current, range

**How it is checked.** `bridge_balance` gives the unknown. `mna_solve`, the circuit solver, then has
to find zero volts across the detector. For a meter, it has to find full-scale current in the coil.
Both are part of the basic install.

### Later slices, in order

1. Kelvin with a draggable link resistance and unequal inner arms (S)
2. Voltmeter loading: what the meter does to the circuit it measures (S)
3. Error budget: drag tolerances, compare % of reading with % of full scale (M)
4. Two-wattmeter method with a draggable phase angle (M)
5. Wien bridge and Lissajous figures (M)

Solvers still to write: Kelvin with unequal arms, Wien, voltmeter loading, error budget,
two-wattmeter and Lissajous.

### Reference numbers for tests

- **Hay.** ω = 1000 rad/s. R1 = 500 Ω in series with C1 = 1 µF. R2 = R3 = 1 kΩ.
  Z1 = 500 − j1000, so Zx = 10⁶ / Z1 = 400 + j800. Answer: **400 Ω and 0.8 H**.
- **Schering.** Cx = C2 × R4 / R3, with R4 opposite the unknown. With C2 = 100 nF, R4 = 100 Ω and
  R3 = 1000 Ω, the answer is **10 nF**.
- **Kelvin with unequal arms.** P/Q = 100/1000, p/q = 101/1000, S = 0.01 Ω, link 0.1 Ω.
  X = (P/Q)S + [q × link / (p + q + link)] × (P/Q − p/q)
  = 0.001 + 0.090818 × (−0.001) = **0.909 mΩ**. The matched-arm formula gives 1.000 mΩ.
- **Wheatstone off balance.** 10 V, three arms of 100 Ω and one of 110 Ω. The detector sees
  10 × (110/210 − 1/2) = **0.238 V**.
- **Loading.** 10 V across two 100 kΩ resistors, read with a 200 kΩ meter. 100k in parallel with
  200k is 66.67k, so the meter reads **4.00 V**, not 5 V.

### Risks

- Textbooks name the arms differently. Label every arm on the drawing.
- Two-knob balancing can be slow. Show which knob matters more at each moment.

### Decisions for a maintainer

| Question | Recommendation |
|---|---|
| Hide the mystery value until the null? | Yes, with a "Show value" button |
| Keep the bridge and meter tools for agents? | Yes, as thin callers of the solvers |

---

## Power one-line Studio (#82)

### What is left

| "Done when" | Now | Left |
|---|---|---|
| Its own studio with an editable one-line | A fixed two-bus page | Place buses, connect lines, save and undo |
| Topology or load changes move voltages and flows | Load and line values do | Topology |
| Checks use real engines, otherwise Unchecked | Exact two-bus answer, no label shown | An independent check and a visible label |

### First slice (L)

**What the student sees.** A three-bus example. They drag buses, pull lines between them and drag
load arrows. Voltage colours, angles and flow arrows respond.

**Limits.** Six buses, one source, one voltage level. A small canvas, not a grid control room.

**Saved state**

    base:  MVA, kV
    buses: id, name, x, y, kind
    lines: id, from, to, r (ohm), x (ohm)
    loads: id, bus, MW, Mvar

**Solver.** A new `engines/bus_network.py` with a small Newton load flow. It says plainly when there
is no solution.

**How it is checked**

- Networks with no loops: a separate backward/forward sweep, working from the list of lines and
  sharing no matrix code. This gives Verified without pandapower.
- Networks with loops: pandapower when it is installed, otherwise Unchecked.

### Later slices, in order

1. Click a bus to fault it: three-phase only, with contributions and fault MVA (M)
2. Line-length slider: short, π and long models, and the Ferranti rise (M)
3. Transformers and the per-unit diagram (M)
4. Gauss-Seidel, one step at a time (S)
5. Feeder with a capacitor and a power-factor target (S)

Solvers still to write: network load flow, sweep, bus-impedance fault, long-line model and
capacitor sizing.

### Reference numbers for tests

- **Load flow.** V1 = 1, Z = j0.28, load 0.96 + j0, all per unit. V⁴ − V² + 0.28² × 0.96² = 0,
  so V² is 0.9216 or 0.0784. The working answer is **0.96 at −16.26°**. Reject 0.28, the
  low-voltage solution. The first Gauss-Seidel step from a flat start is 1 − j0.2688.
- **Ferranti.** 300 km lossless line, 50 Hz, wave speed 3 × 10⁵ km/s. βl = π/10 = 18°.
  Vr/Vs = 1/cos 18° = **1.0515**. The π model gives 1.0519. The short model gives 1.
- **Fault.** Source j0.1 and line j0.2 on 100 MVA, 11 kV. I = 1/0.3 = 3.333 per unit, which is
  **333 MVA**. Base current is 100/(√3 × 11) = 5.249 kA, so the fault is **17.5 kA**.

### Risks

- Heavy loads can have no solution. Say so, and keep the last good picture marked "Out of date".
- Both load-flow methods use the same line model. Agreement does not show that the model suits the
  line, so show a warning when a line is too long for it.

### Decisions for a maintainer

| Question | Recommendation |
|---|---|
| Write a small load-flow solver, or require pandapower? | Write it, so the studio works on every install. pandapower stays a checker |
| Does the sweep count as independent? | Yes, if it shares no matrix code |
| Generator (PV) buses in the first slice? | No |
| Voltage before a fault? | 1.0 per unit, as in textbooks |

---

## Which to build first

**Measurements.** Its first slice is smaller, needs no new network solver, and every check runs on the
basic install. Its drag, live picture and check pattern then carries over to Power.

## Further reading

- https://en.wikipedia.org/wiki/Hay%27s_bridge
- https://en.wikipedia.org/wiki/Kelvin_bridge
- https://pandapower.readthedocs.io/en/latest/powerflow/ac.html
