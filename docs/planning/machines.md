# Machines Studio plan (issue #81)

Goal: a studio for EEC-206 where a student drags something and the curve or
arrow moves, and where a lab or homework number can be checked. It must be
useful with no AI agent connected.

Rule: a number is Verified only when a second, different method agrees.
Otherwise it is Unchecked.

## 1. Where it stands

| Item | First version | Left to do |
|---|---|---|
| Four machines | Done: induction motor, transformer, synchronous generator, DC motor | Synchronous motor, DC generator |
| Plain names, units, sliders | Done, with typing as well | - |
| Clear drawings | Done: torque, efficiency and speed curves, voltage arrows | Equivalent circuit, linked views |
| One sentence on what the numbers mean | Done | - |
| Links to a lesson and a practice question | Done | - |
| Phone layout and accessibility | Browser tests written | Repeat for each new view |
| Dragging the drawing itself | Not yet, sliders only | All four views |
| Motor torque and generator regulation | Tested in the code; the page says "Not checked a second way" | A live second check and a status |
| Test readings to circuit | Partly: only the two losses can be set | All open- and short-circuit readings |
| Saved work, undo, agent tools | Not yet | First slice |

Against "Done when" in the issue:

- Own studio: not yet. It shares a page with the other small studios.
- A change moves the curve: yes, through sliders.
- One homework path end to end: partly. Torque and slip work, but the stator
  values and magnetising reactance are fixed and hidden.
- Solvers own Verified: not yet.

## 2. The four views

| View | Student drags | What moves | Second method |
|---|---|---|---|
| Induction | Point on the curve, rotor resistance, frequency | Torque curve, peak, motoring, braking and generating bands | Thevenin circuit against a full circuit solution |
| Transformer | Load arrow, from lagging to leading | Circuit, input voltage arrow, regulation, efficiency | Input power against output plus losses; arrows against a closed formula |
| Synchronous | Current arrow; field at fixed power | Internal voltage arrow, V-curve | Arrow sum against a closed formula |
| DC | Field-resistance line, load torque | Build-up point, speed line | Curve crossing against a numeric search |

## 3. Solvers still needed

- Exact transformer regulation. The present function is approximate and
  assumes a lagging load.
- Synchronous reactance from open- and short-circuit tests, and the V-curve.
- DC magnetisation curve, critical resistance and self-excitation.
- Induction torque at zero slip.
- A delta option in the torque and slip solver, which assumes star.

## 4. First slice (medium): the induction view

It comes first because two different solvers already exist.

- Add a `machines_studio` package: state, compute, agent tools. Add its web
  routes and an `InductionView`.
- Move the general part of the Signals number check into the shared studio
  code, so both studios use it.
- Compute the motor by solving its two circuit equations together, and find
  the peak by search. Check torque with the Thevenin solver and current with
  the series-parallel solver.
- Show every motor value, and Verified or Unchecked beside each result.
- Save the state in a session with undo and redo, as Signals does. This needs
  the session changes from PR #101 on main.
- Agent tools, all starting `machines_studio_`: `get_state`, `set`,
  `load_example`, `compute`, `reset`, `undo`, `redo`.
- Keep the present page for the other three machines until each is replaced.

## 5. Later slices, one pull request each

1. Transformer (medium): all test readings, load arrow, and a box for "does
   my lab number match".
2. Synchronous (large): regulation, reactance from tests, V-curve.
3. DC (medium): build-up, critical resistance, speed line. Retire the old
   Machines page. This closes #81.
4. Extras (small): export, notes, constant V/f curves, command line.

## 6. Reference cases for the tests

Worked by hand. Every slice also tests one Verified case, one that must stay
Unchecked, undo, and a drag in the browser with no agent.

**Induction.** 460 V star, 60 Hz, 4 poles. R1 0.641, X1 1.106, R2 0.332,
X2 0.464, Xm 26.3 ohm. Slip 0.022.

- Phase voltage 265.58 V. R2/s = 15.091 ohm.
- Rotor and magnetising branches together: 11.057 + j6.690 ohm.
- Input impedance |11.698 + j7.796| = 14.058 ohm, so current = 18.89 A.
- Torque = 3 x 18.892^2 x 11.057 / 188.50 = 62.8 N.m.
- Thevenin: 0.590 + j1.075 ohm, 254.8 V.
- Slip at peak = 0.332 / sqrt(0.590^2 + 1.539^2) = 0.2014.
- Peak torque = 3 x 254.8^2 / (377 x (0.590 + 1.648)) = 230.8 N.m.

**Transformer.** 10 kVA, 2300/230 V. Open circuit on the low side: 230 V, 2 A,
200 W. Short circuit on the high side: 120 V, 4 A, 300 W.

- Core: 230^2/200 = 264.5 ohm. Magnetising current 1.801 A, so 127.7 ohm.
- Series: 300/16 = 18.75 ohm; sqrt(30^2 - 18.75^2) = 23.42 ohm.
- Full load 4.348 A, copper loss 354.4 W.
- Efficiency at 0.8 power factor = 8000/8554.4 = 93.52%.
- Regulation at 0.8 lagging: 2426.5 V needed, +5.50%.
- Regulation at 0.6 leading: 2271.0 V needed, -1.26%.

**Synchronous.** 230 V per phase, reactance 8 ohm.

- 10 A, resistance 0.5 ohm. 0.8 lagging: |282 + j61| = 288.5 V, +25.4%.
  0.8 leading: |186 + j67| = 197.7 V, -14.0%.
- V-curve, no resistance, 1840 W per phase. Unity: 8 A and 238.7 V.
  At 0.8 power factor, 10 A: 285.3 V over-excited, 192.9 V under-excited.

**DC.**

- Motor: 220 V, 0.5 ohm, constant 1.2, load 20 N.m. Current 16.67 A, speed
  211.67/1.2 = 176.4 rad/s, or 1684 rpm.
- Generator curve (A, V): (0.2, 40), (0.4, 80), (0.6, 114), (0.8, 138),
  (1, 155). Critical resistance 80/0.4 = 200 ohm.
- With 160 ohm: 138 + 85(I - 0.8) = 160I, so I = 0.933 A and 149.3 V.

## 7. Risks

- `solve_induction_motor` gives a simplified slip at peak torque: 0.2115,
  against 0.2014 in the case above. Do not use it as a check.
- Textbooks often simplify the Thevenin circuit too, which gives 0.198. Show
  "simplified method" beside a mismatch, so a student is not told they are
  wrong.
- The transformer solver accepts impossible readings, where watts exceed volts
  times amps. The studio must refuse them.
- It also assumes the open-circuit test is on the low side and the
  short-circuit test on the high side. Say so on the page.

## 8. Decisions for a maintainer

| Question | Recommendation |
|---|---|
| Which view first? | Induction: no new solver needed |
| Copy the maths into the browser? | No. Keep one copy on the server unless dragging feels slow |
| Do two methods on the same circuit count as independent? | Yes, if the methods differ |
| Salient-pole machines? | Later. Add a row to `CANNOT_DO.md` |
| Keep the present page meanwhile? | Yes, until the DC slice |
