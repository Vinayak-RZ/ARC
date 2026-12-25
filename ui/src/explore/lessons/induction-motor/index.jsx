import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { MOTOR, atFrequency, breakdown, rotorAmps, runsAt, slipAt, syncRpm, torque } from "./maths.js";
import { Race } from "./Race.jsx";

/** Torque against speed, from standstill to just under the field's speed. */
const curve = (m) => sample((rpm) => torque(m, slipAt(m, rpm)), 0, syncRpm(m) - 0.01, 400);
const pct = (x) => `${(x * 100).toFixed(1)}%`;

function useSlip() {
  const [load, setLoad] = useState(40);
  const at = runsAt(MOTOR, load);
  const top = breakdown(MOTOR);
  let say;
  if (!at) say = { tone: "bad", text: `Too much. The most it can pull is ${Math.round(top.torque)} N·m, so it slows down and stops.` };
  else if (load === 0) say = { tone: "warn", text: "Nothing to pull, so it runs level with the field. The rotor feels no change, carries no current, and makes no force." };
  else say = { tone: "warn", text: `It falls ${Math.round(at.slip * 1500)} rpm behind the field. That gap drives ${Math.round(rotorAmps(MOTOR, at.slip))} A in the rotor, just enough to carry the load.` };
  return {
    say,
    left: { title: "When the field has gone round once", chart: <Race slip={at ? at.slip : null} /> },
    right: { title: "How hard it pulls at each speed", chart: (
      <LineChart label={at ? `Runs at ${Math.round(at.rpm)} rpm` : "Stalled"} x={[0, 1500]} y={[0, 200]} xTicks={[0, 500, 1000, 1500]} xLabel="speed (rpm)" yLabel="torque (N·m)" lines={[{ points: curve(MOTOR) }]} marks={load ? [{ y: load, label: "load" }] : []} dots={[at ? { x: at.rpm, y: load, tone: "good" } : { x: 0, y: torque(MOTOR, 1), tone: "bad", label: "stopped" }]} />
    ) },
    controls: <Slider label="Load" value={load} min={0} max={190} step={2} shown={`${load} N·m`} onChange={setLoad} />,
    goal: { text: "Load the motor until it can no longer keep going.", done: !at },
    why: [
      ["The field turns at a speed set by the supply", "n_s = \\frac{120 f}{p}", "120 × 50 ÷ 4 poles = 1500 rpm"],
      ["The rotor must lag to be pulled. This lag is slip", "s = \\frac{n_s - n}{n_s}", at ? `(1500 − ${Math.round(at.rpm)}) ÷ 1500 = ${pct(at.slip)}` : "stopped, so slip is 100%"],
    ],
  };
}

function useStart() {
  const [r2, setR2] = useState(MOTOR.r2);
  const m = { ...MOTOR, r2 };
  const [need, run] = [120, 50];
  const start = torque(m, 1);
  const heat = (r) => runsAt({ ...MOTOR, r2: r }, run).slip * 100;
  const done = start >= need;
  return {
    say: done
      ? { tone: "good", text: `It starts, with ${Math.round(start)} N·m. The price: once running, ${heat(r2).toFixed(1)}% of the power now ends up as heat in the rotor.` }
      : { tone: "warn", text: `At standstill it makes only ${Math.round(start)} N·m, and the load needs ${need}. It hums and does not move.` },
    left: { title: "Pull at each speed, with more rotor resistance", chart: (
      <LineChart label={`Starting torque ${Math.round(start)} newton metres`} x={[0, 1500]} y={[0, 200]} xTicks={[0, 500, 1000, 1500]} xLabel="speed (rpm)" yLabel="torque (N·m)" lines={[{ points: curve(MOTOR), tone: "ghost" }, { points: curve(m) }]} marks={[{ y: need, label: "needed to start" }]} dots={[{ x: 0, y: start, tone: done ? "good" : "bad" }]} />
    ) },
    right: { title: "Power lost as heat in the rotor, once running", chart: (
      <LineChart label={`${heat(r2).toFixed(1)} percent lost`} x={[0.4, 2.4]} y={[0, 15]} xLabel="rotor resistance (Ω)" yLabel="lost (%)" lines={[{ points: sample(heat, 0.4, 2.4, 40), tone: "second" }]} dots={[{ x: r2, y: heat(r2), tone: "second" }]} />
    ) },
    controls: <Slider label="Resistance" value={r2} min={0.4} max={2.4} step={0.05} shown={`${r2.toFixed(2)} Ω`} onChange={setR2} />,
    goal: { text: "Make it start against a load that needs 120 N·m.", done },
    why: [
      ["Resistance moves the peak, not its height", "s_{max} = \\frac{R_2}{\\sqrt{R_{th}^2 + (X_{th} + X_2)^2}}", `the peak is now at ${Math.round(1500 * (1 - Math.min(1, breakdown(m).slip)))} rpm, still ${Math.round(breakdown(m).torque)} N·m`],
      ["The share of power lost in the rotor is the slip", "P_{heat} = s\\,P_{gap}", "so slip-ring motors add resistance to start, then switch it out"],
    ],
  };
}

function useSpeed() {
  const [hz, setHz] = useState(50);
  const m = atFrequency(MOTOR, hz);
  const load = 50;
  const at = runsAt(m, load);
  const done = Boolean(at) && Math.abs(at.rpm - 600) <= 25;
  let say;
  if (!at) say = { tone: "bad", text: "Too low. At this frequency the wires' own resistance eats the voltage, and it cannot hold the load." };
  else if (done) say = { tone: "good", text: `About ${Math.round(at.rpm)} rpm, and it wastes little. The whole curve moved, instead of the motor being dragged down it.` };
  else if (hz > 50) say = { tone: "warn", text: `${Math.round(at.rpm)} rpm. The voltage cannot rise past 400 V, so the field gets weaker and so does the pull.` };
  else say = { tone: "warn", text: `${Math.round(at.rpm)} rpm. The field itself now turns at ${Math.round(syncRpm(m))} rpm, and the rotor follows just behind.` };
  return {
    say,
    left: { title: "Pull at each speed, carrying 50 N·m", chart: (
      <LineChart label={at ? `Runs at ${Math.round(at.rpm)} rpm` : "Stalled"} x={[0, 1800]} y={[0, 200]} xTicks={[0, 600, 1200, 1800]} xLabel="speed (rpm)" yLabel="torque (N·m)" lines={[{ points: curve(MOTOR), tone: "ghost" }, { points: curve(m) }]} marks={[{ y: load, label: "load" }]} dots={[at ? { x: at.rpm, y: load, tone: done ? "good" : "second" } : { x: 0, y: torque(m, 1), tone: "bad" }]} />
    ) },
    right: { title: "The voltage goes with the frequency", chart: (
      <LineChart label={`${Math.round(m.volts)} volts at ${hz} hertz`} x={[0, 60]} y={[0, 500]} xLabel="frequency (Hz)" yLabel="voltage (V)" lines={[{ points: [[0, 0], [50, 400], [60, 400]] }]} dots={[{ x: hz, y: m.volts, tone: done ? "good" : "second", label: `${Math.round(m.volts)} V` }]} />
    ) },
    controls: <Slider label="Frequency" value={hz} min={5} max={60} step={0.5} shown={`${hz} Hz`} onChange={setHz} />,
    goal: { text: "Run it at about 600 rpm, still carrying the 50 N·m.", done },
    why: [
      ["Changing the supply frequency moves the field", "n_s = \\frac{120 f}{p}", `${syncRpm(m)} rpm at ${hz} Hz`],
      ["Voltage must follow, or the iron fills up with field", "\\Phi \\propto \\frac{V}{f}", `${Math.round(m.volts)} ÷ ${hz} = ${(m.volts / hz).toFixed(1)} V per Hz. This is V/f control`],
    ],
  };
}

const STEPS = [
  { id: "slip", tab: "Slip", q: "Why can't it catch the field?", intro: "Coils around the outside make a field that spins. The rotor chases it. Now give it something to pull.", use: useSlip },
  { id: "start", tab: "Starting", q: "Why won't it start?", intro: "Standing still is the hardest moment. This rotor has a knob that adds resistance to its winding.", use: useStart },
  { id: "speed", tab: "Speed", q: "How do you slow it down well?", intro: "Loading it down wastes power and risks a stall. Changing the supply frequency moves the field itself.", use: useSpeed },
];

/** The induction motor: slip, starting torque and V/f speed control. */
export default function InductionMotor({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
