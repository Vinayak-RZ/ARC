import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { alongTheWay, drop, shares, shortCircuit } from "./maths.js";

const NAMES = ["", "station", "after transformer", "far end"];
const stair = (vals) => vals.flatMap((v, i) => [[i + 0.6, v], [i + 1.4, v]]);

function useCross() {
  const [base, setBase] = useState(220);
  const pts = alongTheWay(base);
  const done = Math.abs(base - 132) < 1;
  let say;
  if (done) say = { tone: "good", text: "The jump is gone. On paper the transformer has vanished, and the far end reads 0.95. Anyone can see that 5% was lost." };
  else say = { tone: "warn", text: `Measured against ${base} kV, the voltage seems to jump to ${pts[1].share.toFixed(2)} at the transformer. Nothing is wrong there. The yardstick is.` };
  return {
    say,
    left: { title: "In kilovolts", chart: (
      <LineChart label="11, 132 and 125 kilovolts" x={[0.5, 3.5]} y={[0, 150]} xTicks={[1, 2, 3]} fmtX={(i) => NAMES[i]} xLabel="" yLabel="voltage (kV)" lines={[{ points: stair(pts.map((p) => p.kv)), tone: "sum" }]} />
    ) },
    right: { title: "As a share of what is normal there", chart: (
      <LineChart label={pts.map((p) => p.share.toFixed(2)).join(", ")} x={[0.5, 3.5]} y={[0, 1.5]} yTicks={[0, 0.5, 1, 1.5]} xTicks={[1, 2, 3]} fmtX={(i) => NAMES[i]} xLabel="" yLabel="voltage (per unit)" lines={[{ points: stair(pts.map((p) => p.share)), tone: done ? "good" : "second" }]} marks={[{ y: 1 }]} />
    ) },
    controls: <Slider label="High side base" value={base} min={100} max={300} step={2} shown={`${base} kV`} onChange={setBase} />,
    goal: { text: "Choose the base so that the transformer causes no jump.", done },
    why: [
      ["Divide by what is normal at that place", "V_{pu} = \\frac{V}{V_{base}}", `132 ÷ ${base} = ${(132 / base).toFixed(2)}`],
      ["The two bases must have the transformer's own ratio", "V_{base,2} = V_{base,1}\\,\\frac{V_2}{V_1}", "11 kV × 132 ÷ 11 = 132 kV"],
    ],
  };
}

const BIG = { mva: 100, percent: 12 };
function useShare() {
  const [pc, setPc] = useState(5);
  const [a, b] = shares(150, BIG, { mva: 50, percent: pc });
  const worst = Math.max(a.used, b.used);
  const done = worst <= 1.03;
  const bar = (x, y) => [[x - 0.25, 0], [x - 0.25, y], [x + 0.25, y], [x + 0.25, 0]];
  let say;
  if (done) say = { tone: "good", text: "Both are exactly full. When the percentages match, each takes a share that fits its size." };
  else if (b.used > a.used) say = { tone: "bad", text: `The small one carries ${Math.round(b.used * 100)}% of its rating and overheats, while the big one is at ${Math.round(a.used * 100)}%.` };
  else say = { tone: "bad", text: `Now the big one is overloaded, at ${Math.round(a.used * 100)}%, and the small one is at ${Math.round(b.used * 100)}%.` };
  return {
    say,
    left: { title: "How full each transformer is", chart: (
      <LineChart label={`Big ${Math.round(a.used * 100)} percent, small ${Math.round(b.used * 100)} percent`} x={[0.4, 2.6]} y={[0, 200]} xTicks={[1, 2]} fmtX={(i) => ["", "100 MVA, 12%", `50 MVA, ${pc}%`][i]} xLabel="" yLabel="load (% of its rating)" marks={[{ y: 100, label: "full" }]} areas={[{ points: bar(1, a.used * 100), tone: a.used > 1.03 ? "bad" : "good" }, { points: bar(2, b.used * 100), tone: b.used > 1.03 ? "bad" : "good" }]} lines={[{ points: bar(1, a.used * 100), tone: a.used > 1.03 ? "bad" : "good" }, { points: bar(2, b.used * 100), tone: b.used > 1.03 ? "bad" : "good" }]} />
    ) },
    right: { title: "Load on the small one, for every percentage", chart: (
      <LineChart label={`${Math.round(b.used * 100)} percent at ${pc} percent impedance`} x={[3, 20]} y={[0, 250]} xLabel="its impedance (%)" yLabel="load (% of its rating)" lines={[{ points: sample((q) => 100 * shares(150, BIG, { mva: 50, percent: q })[1].used, 3, 20) }]} marks={[{ y: 100, label: "full" }]} dots={[{ x: pc, y: b.used * 100, tone: done ? "good" : b.used > 1.03 ? "bad" : "second" }]} />
    ) },
    controls: <Slider label="Small one" value={pc} min={3} max={20} step={0.5} shown={`${pc}%`} onChange={setPc} />,
    goal: { text: "Feed 150 MVA without overloading either transformer.", done },
    why: [
      ["Load follows rating divided by percent", "\\frac{S_A}{S_B} = \\frac{S_{A,rated}/Z_A\\%}{S_{B,rated}/Z_B\\%}", `${a.mva.toFixed(0)} MVA and ${b.mva.toFixed(0)} MVA`],
      ["To compare two parts, write both on one base", "Z_{new} = Z_{old}\\,\\frac{S_{new}}{S_{old}}", `${pc}% on 50 MVA is ${pc * 2}% on 100 MVA`],
    ],
  };
}

function usePercent() {
  const [pc, setPc] = useState(4);
  const amps = shortCircuit(pc);
  const lost = drop(pc);
  const done = amps <= 12 && lost <= 6;
  let say;
  if (done) say = { tone: "good", text: `${amps.toFixed(0)} times normal current in a short circuit, and ${lost.toFixed(1)}% voltage lost on an ordinary day. Large power transformers are often built near 10%, for this reason.` };
  else if (amps > 12) say = { tone: "bad", text: `A short circuit would draw ${amps.toFixed(0)} times normal current. The breaker cannot stop that.` };
  else say = { tone: "warn", text: `The short circuit is tame, but ${lost.toFixed(1)}% of the voltage is lost every day at full load.` };
  return {
    say,
    left: { title: "Current into a short circuit", chart: (
      <LineChart label={`${amps.toFixed(1)} times normal`} x={[3, 20]} y={[0, 35]} xLabel="impedance (%)" yLabel="current (× normal)" lines={[{ points: sample(shortCircuit, 3, 20) }]} marks={[{ y: 12, label: "most the breaker can stop" }]} dots={[{ x: pc, y: amps, tone: amps <= 12 ? "good" : "bad" }]} />
    ) },
    right: { title: "Voltage lost at full load", chart: (
      <LineChart label={`${lost.toFixed(1)} percent lost`} x={[3, 20]} y={[0, 15]} xLabel="impedance (%)" yLabel="lost (%)" lines={[{ points: sample(drop, 3, 20) }]} marks={[{ y: 6, label: "most that customers accept" }]} dots={[{ x: pc, y: lost, tone: lost <= 6 ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Impedance" value={pc} min={3} max={20} step={0.5} shown={`${pc}%`} onChange={setPc} />,
    goal: { text: "Satisfy both the breaker and the customers.", done },
    why: [
      ["One number gives the short circuit at a glance", "I_{sc} = \\frac{1}{Z_{pu}}", `1 ÷ ${(pc / 100).toFixed(3)} = ${amps.toFixed(1)} times normal`],
      ["And the everyday loss too", "\\Delta V \\approx X_{pu}\\sin\\varphi", `about ${(pc * 0.6).toFixed(1)}% at power factor 0.8`],
    ],
  };
}

const STEPS = [
  { id: "cross", tab: "Compare", q: "How do you compare 11 kV with 132 kV?", intro: "Divide each voltage by what is normal at that place, called the base. The station side uses 11 kV. You choose the base for the high side.", use: useCross },
  { id: "share", tab: "Share", q: "Can two transformers work side by side?", intro: "A transformer's impedance is given in percent of its own size. That makes a big and a small one easy to compare.", use: useShare },
  { id: "percent", tab: "Choose", q: "What is a good percentage?", intro: "You are ordering one transformer. One number on its nameplate decides two things at once.", use: usePercent },
];

/** One set of numbers: per-unit values, sharing between transformers, and choosing percent impedance. */
export default function OneSetOfNumbers({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
