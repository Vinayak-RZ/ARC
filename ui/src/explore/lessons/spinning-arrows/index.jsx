import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { LOAD, add, arrow, corrected, height, neutral, size } from "./maths.js";
import { Arrows } from "./Arrows.jsx";

const wave = (a) => sample((t) => height(a, t), 0, 2, 300);
const amps = (x) => `${x.toFixed(1)} A`;

function useAdd() {
  const [big, setBig] = useState(3);
  const [deg, setDeg] = useState(40);
  const [a, b] = [arrow(3, 0), arrow(big, deg)];
  const sum = add(a, b);
  const s = size(sum);
  const done = s < 0.3;
  let say;
  if (done) say = { tone: "good", text: "Gone. Equal and opposite arrows end where they began, so the two waves cancel at every moment." };
  else if (s > big + 3 - 0.05) say = { tone: "warn", text: `In step, the sizes simply add: ${s.toFixed(1)} V.` };
  else say = { tone: "warn", text: `3 and ${big.toFixed(1)} make ${s.toFixed(1)}, not ${(3 + big).toFixed(1)}. Arrows that point different ways never add up fully.` };
  return {
    say,
    left: { title: "Put the arrows end to end", chart: <Arrows reach={5.6} label={`3 volts and ${big.toFixed(1)} volts at ${deg} degrees add to ${s.toFixed(1)}`} arrows={[{ to: a, tone: "good", label: "3 V", flip: deg >= 0 }, { at: a, to: b, tone: "second", label: big > 0.4 ? `${big.toFixed(1)} V` : "", flip: deg >= 0 }, { to: sum, tone: "sum", label: s < 1 ? "" : `${s.toFixed(1)} V`, flip: deg < 0 }]} /> },
    right: { title: "The waves they make as they spin", chart: (
      <LineChart label="Two waves and their sum" x={[0, 2]} y={[-8, 8]} yTicks={[-5, 0, 5]} xLabel="cycles" yLabel="voltage (V)" lines={[{ points: wave(a) }, { points: wave(b), tone: "second" }, { points: wave(sum), tone: "sum" }]} />
    ) },
    controls: (
      <>
        <Slider label="Size" value={big} min={0} max={5} step={0.1} shown={`${big.toFixed(1)} V`} onChange={setBig} />
        <Slider label="Angle" value={deg} min={-180} max={180} step={5} shown={`${deg}°`} onChange={setDeg} />
      </>
    ),
    goal: { text: "Make the second wave wipe out the first.", done },
    why: [
      ["A wave is the height of a spinning arrow", "v(t) = V_m \\sin(\\omega t + \\phi)", "its length is the size, its angle is the head start"],
      ["This arrow is called a phasor", "V_1\\angle\\phi_1 + V_2\\angle\\phi_2", `3∠0° + ${big.toFixed(1)}∠${deg}° has size ${s.toFixed(2)}`],
    ],
  };
}

function useFactor() {
  const [uF, setUF] = useState(0);
  const now = corrected(LOAD, uF);
  const before = corrected(LOAD, 0);
  const done = now.pf >= 0.95;
  let say;
  if (now.q < -300) say = { tone: "warn", text: `Too much. Now the capacitor's own current is wasted, and the wires carry ${amps(now.amps)} again.` };
  else if (done) say = { tone: "good", text: `Same 2 kW of work, but the wires carry ${amps(now.amps)} instead of ${amps(before.amps)}, so they waste ${Math.round((1 - (now.amps / before.amps) ** 2) * 100)}% less heat.` };
  else say = { tone: "warn", text: `The wires carry ${amps(now.amps)}, though 2 kW needs only ${amps(LOAD.watts / LOAD.volts)}. The extra current sloshes back and forth and does no work.` };
  const back = (LOAD.vars - now.q) / 1000;
  return {
    say,
    left: { title: uF ? "The capacitor (orange) takes over the lending" : "Power that works, and power that only sloshes", chart: <Arrows reach={2.3} x0={150} label={`2 kilowatts of work, ${(now.q / 1000).toFixed(1)} kilovars sloshing`} arrows={[{ to: [2, 0], tone: "good", label: "2 kW of work", flip: now.q >= 0 }, { at: [2, 0], to: [0, 2], tone: "ghost", label: "motor borrows", flip: true }, ...(back > 0.02 ? [{ at: [2.12, 2], to: [0, -back], tone: "second", label: "" }] : []), { to: [2, now.q / 1000], tone: "sum", label: Math.abs(now.q) < 700 ? "" : `${(now.va / 1000).toFixed(1)} kVA in the wires`, flip: now.q < 0 }]} /> },
    right: { title: "Current in the supply wires", chart: (
      <LineChart label={`${amps(now.amps)} with ${uF} microfarads`} x={[0, 240]} y={[0, 15]} xLabel="capacitor (µF)" yLabel="current (A)" lines={[{ points: sample((c) => corrected(LOAD, c).amps, 0, 240) }]} marks={[{ y: LOAD.watts / LOAD.volts, label: "least possible" }]} dots={[{ x: uF, y: now.amps, tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Capacitor" value={uF} min={0} max={240} step={5} shown={`${uF} µF`} onChange={setUF} />,
    goal: { text: "Add a capacitor that brings the power factor to 0.95 or better.", done },
    why: [
      ["Power factor is work over what the wires feel", "\\text{pf} = \\frac{P}{S} = \\cos\\phi", `${LOAD.watts} ÷ ${Math.round(now.va)} = ${now.pf.toFixed(2)}${now.q < -1 ? " leading" : now.q > 1 ? " lagging" : ""}`],
      ["The capacitor supplies the sloshing part next door", "Q_C = V^2 \\omega C", `230² × 2π50 × ${uF} µF = ${(back * 1000).toFixed(0)} var`],
    ],
  };
}

function useThree() {
  const [c, setC] = useState(2);
  const n = neutral(10, 10, c);
  const s = size(n);
  const done = s < 0.5;
  const [a, b, d] = [arrow(10, 0), arrow(10, -120), arrow(c, 120)];
  return {
    say: done
      ? { tone: "good", text: "Nothing comes back. Each phase is the return path for the other two, so the fourth wire could be left out." }
      : { tone: "warn", text: `The loads are uneven, so ${amps(s)} is left over and flows back through the neutral wire.` },
    left: { title: "The three currents, a third of a turn apart", chart: <Arrows reach={11.5} label={`Currents of 10, 10 and ${c} amps leave ${s.toFixed(1)} amps in the neutral`} arrows={[{ to: a, tone: "good", label: "A" }, { at: a, to: b, tone: "good", label: "B" }, { at: add(a, b), to: d, tone: "second", label: c >= 2 ? "C" : "" }, { to: n, tone: "sum", label: s < 1.5 ? "" : "neutral", flip: c < 10 }]} /> },
    right: { title: "The same currents over time", chart: (
      <LineChart label={`Neutral current ${s.toFixed(1)} amps`} x={[0, 2]} y={[-22, 22]} yTicks={[-20, -10, 0, 10, 20]} xLabel="cycles" yLabel="current (A)" lines={[{ points: wave(a) }, { points: wave(b) }, { points: wave(d), tone: "second" }, { points: wave(n), tone: "sum" }]} />
    ) },
    controls: <Slider label="Load C" value={c} min={0} max={20} step={0.5} shown={amps(c)} onChange={setC} />,
    goal: { text: "A and B draw 10 A each. Make the neutral current vanish.", done },
    why: [
      ["Three equal arrows, 120° apart, close into a triangle", "I_a + I_b + I_c = 0", "so four wires can become three"],
      ["And the total power never dips", "p_a + p_b + p_c = \\tfrac{3}{2} V_m I_m", "each phase pulses, their sum is constant, so motors run smoothly"],
    ],
  };
}

const STEPS = [
  { id: "add", tab: "Two arrows", q: "What do 3 volts and 3 volts make?", intro: "Each wave can be drawn as an arrow that spins once per cycle. To add waves, add arrows.", use: useAdd },
  { id: "factor", tab: "Wasted current", q: "Why is the current too big?", intro: "A motor takes 2 kW of real work, and also borrows power for its magnetic field and hands it back, 100 times a second.", use: useFactor },
  { id: "three", tab: "Three phases", q: "Where does the return current go?", intro: "Three loads share one return wire, the neutral. Change the third load and watch what comes back.", use: useThree },
];

/** Spinning arrows: phasors, power factor and three-phase balance. */
export default function SpinningArrows({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
