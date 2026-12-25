import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { boxVolts, loaded, outside, point, twin } from "./maths.js";
import { TwoBatteries, TwoBoxes } from "./Drawings.jsx";

const TRUE = outside();
const minus = (v, d = 1) => v.toFixed(d).replace("-", "−");

function useCopy() {
  const [v, setV] = useState(12);
  const [r, setR] = useState(3);
  const miss = Math.max(Math.abs(v - TRUE.volts), Math.abs(twin(v, r, 6) - boxVolts(6)));
  const done = miss < 0.35;
  let say;
  if (done) say = { tone: "good", text: "Your copy now gives the same reading for every load. From outside, nobody can tell the two apart, however much is hidden in the box." };
  else if (Math.abs(v - TRUE.volts) >= 0.35) say = { tone: "warn", text: `With nothing connected the box gives ${TRUE.volts} V, and your copy gives ${v.toFixed(1)} V. Match that first.` };
  else say = { tone: "warn", text: "The start matches. Now change the resistor until the slope matches too." };
  return {
    say,
    left: { title: "A box of unknown parts, and your copy of it", chart: <TwoBoxes volts={v} ohms={r} done={done} /> },
    right: { title: "Readings from the box, and the line your copy gives", chart: (
      <LineChart label={`Your copy starts at ${v.toFixed(1)} volts and falls ${r.toFixed(1)} volts for each milliamp`} x={[0, 8]} y={[0, 14]} xLabel="current taken (mA)" yLabel="voltage (V)" lines={[{ points: [[0, v], [8, twin(v, r, 8)]], tone: done ? "good" : "second" }]} dots={[0, 1.5, 3, 4.5, 6].map((i) => ({ x: i, y: boxVolts(i) }))} />
    ) },
    controls: (
      <>
        <Slider label="Battery" value={v} min={0} max={14} step={0.2} shown={`${v.toFixed(1)} V`} onChange={setV} />
        <Slider label="Resistor" value={r} min={0.2} max={4} step={0.1} shown={`${r.toFixed(1)} kΩ`} onChange={setR} />
      </>
    ),
    goal: { text: "Put your line through all the readings.", done },
    why: [
      ["The battery is the voltage with nothing connected", "V_{th} = V_{open}", "8 V for this box"],
      ["The resistor is how much the voltage falls for each amp", "R_{th} = \\frac{V_{open}}{I_{short}}", "8 V ÷ 8 mA = 1 kΩ"],
    ],
  };
}

function useMost() {
  const [r, setR] = useState(4);
  const now = loaded(r);
  const done = now.load >= 15.9;
  let say;
  if (done) say = { tone: "good", text: `${now.load.toFixed(0)} mW, the most this box can ever give. But the box wastes just as much inside itself. Fine for an aerial, terrible for a power station.` };
  else if (r > 1) say = { tone: "warn", text: `The load gets ${now.load.toFixed(1)} mW. It has plenty of voltage but takes too little current.` };
  else say = { tone: "warn", text: `The load gets ${now.load.toFixed(1)} mW. It takes plenty of current, but the voltage has collapsed.` };
  return {
    say,
    left: { title: "Power that reaches the load", chart: (
      <LineChart label={`${now.load.toFixed(1)} milliwatts into ${r.toFixed(1)} kilohms`} x={[0, 6]} y={[0, 20]} xLabel="load (kΩ)" yLabel="power (mW)" lines={[{ points: sample((q) => loaded(q).load, 0, 6) }]} dots={[{ x: r, y: now.load, tone: done ? "good" : "second" }]} />
    ) },
    right: { title: "Share of the power that is put to use", chart: (
      <LineChart label={`${Math.round(now.share * 100)} percent is used`} x={[0, 6]} y={[0, 100]} xLabel="load (kΩ)" yLabel="used (%)" lines={[{ points: sample((q) => loaded(q).share * 100, 0, 6) }]} marks={[{ y: 50, label: "half" }]} dots={[{ x: r, y: now.share * 100, tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Load" value={r} min={0.1} max={6} step={0.1} shown={`${r.toFixed(1)} kΩ`} onChange={setR} />,
    goal: { text: "Get as much power into the load as you can.", done },
    why: [
      ["Most power when the load equals the inside resistance", "R_L = R_{th},\\quad P_{max} = \\frac{V_{th}^2}{4R_{th}}", "8² ÷ (4 × 1 kΩ) = 16 mW"],
      ["And then exactly half is lost", "\\eta = \\frac{R_L}{R_L + R_{th}}", `${Math.round(now.share * 100)}% at this load`],
    ],
  };
}

function useOne() {
  const [b, setB] = useState(8);
  const { fromA, fromB, both } = point(6, b);
  const done = Math.abs(both) < 0.05;
  const bar = (x, y) => [[x - 0.3, 0], [x - 0.3, y], [x + 0.3, y], [x + 0.3, 0]];
  let say;
  if (done) say = { tone: "good", text: "The two shares are equal and opposite, so the point sits at zero. Each battery did its own part, as if the other were only a wire." };
  else say = { tone: "warn", text: `On its own, A gives ${minus(fromA)} V. On its own, B gives ${minus(fromB)} V. Together they give ${minus(both)} V.` };
  return {
    say,
    left: { title: "Two batteries feed one point", chart: <TwoBatteries a={6} b={b} both={both} /> },
    right: { title: "What each battery does alone, and both together", chart: (
      <LineChart label={`A ${minus(fromA)}, B ${minus(fromB)}, both ${minus(both)} volts`} x={[0.4, 3.6]} y={[-4, 8]} xTicks={[1, 2, 3]} fmtX={(v) => ["", "A alone", "B alone", "both"][v]} xLabel="" yLabel="voltage (V)" marks={[{ y: 0 }]} areas={[{ points: bar(1, fromA) }, { points: bar(2, fromB), tone: "second" }]} lines={[{ points: bar(1, fromA) }, { points: bar(2, fromB), tone: "second" }, { points: bar(3, both), tone: "sum" }]} />
    ) },
    controls: <Slider label="Battery B" value={b} min={-14} max={14} step={1} shown={`${String(b).replace("-", "−")} V`} onChange={setB} />,
    goal: { text: "Choose battery B so that the point sits at zero volts.", done },
    why: [
      ["Take the sources one at a time, then add", "V = V_{A\\,alone} + V_{B\\,alone}", `${minus(fromA)} + (${minus(fromB)}) = ${minus(both)} V`],
      ["It works for voltage and current, never for power", "(x + y)^2 \\neq x^2 + y^2", "power goes with the square, so work it out last"],
    ],
  };
}

const STEPS = [
  { id: "copy", tab: "Copy it", q: "What is inside?", intro: "You can only touch the two ends of this box. Five readings are marked on the right. Build something simple that behaves the same.", use: useCopy },
  { id: "most", tab: "Most power", q: "Which load gets the most out of it?", intro: "The same box, now feeding a load. A large load takes little current, and a small one drags the voltage down.", use: useMost },
  { id: "one", tab: "One at a time", q: "Two batteries at once?", intro: "With several sources, look at one at a time and treat the others as plain wire.", use: useOne },
];

/** The box you can't open: Thevenin, maximum power transfer and superposition. */
export default function BlackBox({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
