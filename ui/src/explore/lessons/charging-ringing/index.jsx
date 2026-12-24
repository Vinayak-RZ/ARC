import { useMemo, useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { rcCharge, resonance, rlcDrive, rlcFacts, rlcStep, settleTime } from "./maths.js";
import { Circuit } from "./Circuit.jsx";

const C = 100e-6;
const LC = { v: 5, l: 1, c: C };
const kilo = (r) => `${+(r / 1e3).toFixed(1)} kΩ`;

function useCharge() {
  const [r, setR] = useState(10e3);
  const p = { v: 5, r, c: C };
  const tau = r * C;
  const at1 = rcCharge(p, 1);
  return {
    say: at1 >= 4.75
      ? { tone: "good", text: `After 1 s it is ${Math.round(at1 * 20)}% full. A small resistor lets charge in quickly.` }
      : { tone: "warn", text: `After 1 s it is only ${Math.round(at1 * 20)}% full. The resistor limits how fast charge can flow in.` },
    left: { title: "The capacitor, one second after switching on", chart: <Circuit r={kilo(r)} level={at1 / 5} volts={`${at1.toFixed(1)} V`} /> },
    right: { title: "Its voltage as time passes", chart: (
      <LineChart label={`Voltage after one second ${at1.toFixed(1)} volts`} x={[0, 4]} y={[0, 6]} xLabel="time (s)" yLabel="voltage (V)" lines={[{ points: sample((t) => rcCharge(p, t), 0, 4) }]} marks={[{ y: 5, label: "source" }]} dots={[{ x: 1, y: at1, tone: at1 >= 4.75 ? "good" : "second", label: "after 1 s" }]} />
    ) },
    controls: <Slider label="Resistor" value={r} min={1e3} max={20e3} step={500} shown={kilo(r)} onChange={setR} />,
    goal: { text: "Get it at least 95% full after one second.", done: at1 >= 4.75 },
    why: [
      ["The fuller it is, the slower it fills", "v = V\\left(1 - e^{-t/RC}\\right)", "the gap to the source shrinks, and so does the current"],
      ["The time constant", "\\tau = RC", `${kilo(r)} × 100 µF = ${tau.toFixed(2)} s. One of these gets you 63%, three get you 95%`],
    ],
  };
}

function useRing() {
  const [r, setR] = useState(40);
  const p = { ...LC, r };
  const pts = useMemo(() => sample((t) => rlcStep({ ...LC, r }, t / 1e3), 0, 150, 500), [r]);
  const over = Math.max(...pts.map((q) => q[1])) / 5 - 1;
  const { zeta, critical, wn } = rlcFacts(p);
  const settle = settleTime(p, 0.4);
  const done = over < 0.02 && settle <= 0.06;
  const peak = pts.reduce((a, b) => (b[1] > a[1] ? b : a));
  let say;
  if (over >= 0.02) say = { tone: "warn", text: `It shoots ${Math.round(over * 100)}% past the source and swings back. The coil keeps the current going after the capacitor is full.` };
  else if (done) say = { tone: "good", text: `It arrives in ${Math.round(settle * 1e3)} ms and stops. This is about as fast as it can go without bouncing.` };
  else say = { tone: "warn", text: `No bounce, but it is slow: ${Math.round(settle * 1e3)} ms. The resistor is now holding everything back.` };
  return {
    say,
    left: { title: "At its highest point", chart: <Circuit r={`${r} Ω`} coilText="1 H" level={Math.max(1, peak[1] / 5)} volts={`${Math.max(peak[1], 5 * (over < 0.001 ? 1 : 0)).toFixed(1)} V`} /> },
    right: { title: "Capacitor voltage as time passes", chart: (
      <LineChart label={`Overshoot ${Math.round(over * 100)} percent`} x={[0, 150]} y={[0, 10]} xLabel="time (ms)" yLabel="voltage (V)" lines={[{ points: pts, tone: over >= 0.02 ? "second" : "good" }]} marks={[{ y: 5, label: "source" }]} dots={over >= 0.02 ? [{ x: peak[0], y: peak[1], tone: "second", label: `${peak[1].toFixed(1)} V` }] : []} />
    ) },
    controls: <Slider label="Resistor" value={r} min={10} max={600} step={5} shown={`${r} Ω`} onChange={setR} />,
    goal: { text: "Get there within 60 ms without shooting past.", done },
    why: [
      ["How much it bounces", "\\zeta = \\frac{R}{2}\\sqrt{\\frac{C}{L}}", `ζ = ${zeta.toFixed(2)}. Below 1 it rings, above 1 it creeps`],
      ["The edge between the two", "R = 2\\sqrt{\\frac{L}{C}}", `${Math.round(critical)} Ω here, called critical damping. It swings at about ${(wn / 2 / Math.PI).toFixed(1)} times a second`],
    ],
  };
}

function useResonance() {
  const [f, setF] = useState(8);
  const [r, setR] = useState(20);
  const p = { ...LC, r };
  const f0 = resonance(LC);
  const now = rlcDrive(p, f);
  const best = 5 / r;
  const done = now.amps > 0.98 * best;
  const T = 2e3 / f; // two cycles, in ms
  let say;
  if (done) say = { tone: "good", text: `At ${f.toFixed(1)} Hz the coil and capacitor cancel each other. Only the resistor is left, so the current is at its largest.` };
  else if (f < f0) say = { tone: "warn", text: `Too slow. The capacitor blocks most of the current, which peaks ${Math.round(now.leads)}° before the source.` };
  else say = { tone: "warn", text: `Too fast. The coil blocks most of the current, which peaks ${Math.round(-now.leads)}° after the source.` };
  return {
    say,
    left: { title: "How much current each frequency gets", chart: (
      <LineChart label={`Current ${(now.amps * 1e3).toFixed(0)} milliamps at ${f.toFixed(1)} hertz`} x={[4, 40]} y={[0, 300]} xLabel="frequency (Hz)" yLabel="peak current (mA)" lines={[{ points: sample((g) => rlcDrive(p, g).amps * 1e3, 4, 40, 500) }]} dots={[{ x: f, y: now.amps * 1e3, tone: done ? "good" : "second", label: `${Math.round(now.amps * 1e3)} mA` }]} />
    ) },
    right: { title: "Source and current, in and out of step", chart: (
      <LineChart label={`Current leads by ${Math.round(now.leads)} degrees`} x={[0, 2]} y={[-1.2, 1.2]} yTicks={[-1, 0, 1]} xLabel={`cycles (${T.toFixed(0)} ms shown)`} yLabel="scaled to fit" lines={[{ points: sample((n) => Math.cos(2 * Math.PI * n), 0, 2), tone: "ghost" }, { points: sample((n) => (now.amps / best) * Math.cos(2 * Math.PI * n + (now.leads * Math.PI) / 180), 0, 2), tone: done ? "good" : "second" }]} />
    ) },
    controls: (
      <>
        <Slider label="Frequency" value={f} min={4} max={40} step={0.1} shown={`${f.toFixed(1)} Hz`} onChange={setF} />
        <Slider label="Resistor" value={r} min={20} max={200} step={5} shown={`${r} Ω`} onChange={setR} />
      </>
    ),
    goal: { text: "Find the frequency that gets the most current. Then try a bigger resistor.", done },
    why: [
      ["The two reactances cancel", "\\omega L = \\frac{1}{\\omega C}", "one pushes the current late, the other early, by the same amount"],
      ["This is resonance", "f_0 = \\frac{1}{2\\pi\\sqrt{LC}}", `${f0.toFixed(1)} Hz here. A small resistor makes the peak sharp: Q = ${((2 * Math.PI * f0 * LC.l) / r).toFixed(1)}`],
    ],
  };
}

const STEPS = [
  { id: "charge", tab: "Charging", q: "Why doesn't it charge at once?", intro: "A capacitor fills like a tank. The resistor is the pipe that feeds it.", use: useCharge },
  { id: "ring", tab: "Ringing", q: "Why does it bounce?", intro: "Add a coil. A coil hates a change in current, so the flow does not stop when the tank is full.", use: useRing },
  { id: "resonance", tab: "Resonance", q: "Why does one frequency win?", intro: "Now push the same circuit with a sine wave instead of a switch, and change how fast you push.", use: useResonance },
];

/** Charging and ringing: RC, RLC step and resonance. */
export default function ChargingRinging({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
