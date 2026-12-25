import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { BIG, KINDS, ROOM, SAFE, bundle, charging, spaced, useful } from "./maths.js";
import { Bundle, Tower } from "./Pictures.jsx";

function useSpacing() {
  const [d, setD] = useState(12);
  const x = spaced(d);
  const done = d >= SAFE && x <= 0.402;
  const extra = (spaced(14) / spaced(7) - 1) * 100;
  let say;
  if (done) say = { tone: "good", text: `${x.toFixed(2)} Ω per km, with just enough air. But look how flat the curve is: twice the spacing costs only ${extra.toFixed(0)}% more.` };
  else if (d < SAFE) say = { tone: "bad", text: `Too close. At 400 kV the air between these wires can break down.` };
  else say = { tone: "warn", text: `Safe, at ${x.toFixed(2)} Ω per km. Wider spacing means more field between the wires, and that holds the current back.` };
  return {
    say,
    left: { title: "Three wires on a tower", chart: <Tower apart={d} /> },
    right: { title: "How much the line resists AC", chart: (
      <LineChart label={`${x.toFixed(2)} ohms per kilometre at ${d} metres`} x={[4, 16]} y={[0, 0.5]} xTicks={[4, 6, 8, 10, 12, 14, 16]} xLabel="between wires (m)" yLabel="reactance (Ω per km)" lines={[{ points: sample(spaced, 4, 16) }]} bands={[{ from: 4, to: SAFE, tone: "bad" }]} dots={[{ x: d, y: x }]} />
    ) },
    controls: <Slider label="Spacing" value={d} min={4} max={16} step={0.1} shown={`${d.toFixed(1)} m`} onChange={setD} />,
    goal: { text: "Get the lowest reactance without a spark.", done },
    why: [
      ["Spacing D and wire size r′ sit inside a logarithm", "L = 2\\times10^{-7}\\,\\ln\\frac{D}{r'}", `X = 2π × 50 × L = ${x.toFixed(3)} Ω per km`],
      ["r′ is a little less than the real radius", "r' = 0.7788\\,r", "0.7788 × 16 mm = 12.5 mm, because some of the field is inside the wire"],
    ],
  };
}

function useBundle() {
  const [n, setN] = useState(1);
  const b = bundle(n);
  const done = n === 3;
  let say;
  if (b.buzz) say = { tone: "bad", text: `${b.field.toFixed(1)} kV/cm at the metal, more than the air can stand. The line hisses, and wastes power all day.` };
  else if (done) say = { tone: "good", text: `Three thinner wires, the same aluminium, and it is quiet. The reactance fell too, from ${bundle(1).x.toFixed(2)} to ${b.x.toFixed(2)} Ω per km, so the line can carry more.` };
  else say = { tone: "warn", text: `Quiet, with room to spare for rain and dirt. Real 765 kV lines use four or more.` };
  return {
    say,
    left: { title: "One phase, end on", chart: <Bundle n={n} r={b.r} ring={b.ring} buzz={b.buzz} /> },
    right: { title: "Field at the metal", chart: (
      <LineChart label={`${b.field.toFixed(1)} kilovolts per centimetre, limit ${b.limit.toFixed(1)}`} x={[0.5, 4.5]} y={[16, 24]} yTicks={[16, 18, 20, 22, 24]} xTicks={[1, 2, 3, 4]} xLabel="wires in each phase" yLabel="kV per cm" lines={[{ points: [1, 2, 3, 4].map((k) => [k, bundle(k).field]) }, { points: [1, 2, 3, 4].map((k) => [k, bundle(k).limit]), tone: "bad" }]} dots={[{ x: 4, y: bundle(4).limit, tone: "bad", label: "air breaks down" }, { x: n, y: b.field }]} />
    ) },
    controls: <Slider label="Wires" value={n} min={1} max={4} step={1} shown={String(n)} onChange={setN} />,
    goal: { text: "Stop the buzzing with as few wires as you can.", done },
    why: [
      ["The same charge spread over a wider ring pulls less hard", "D_s = \\sqrt[3]{r'\\,d^2}\\ \\ (\\text{three wires})", `${BIG.gap * 100} cm apart, they act like one tube far fatter than any of them`],
      ["A fat tube also means less reactance", "X = 2\\pi f \\cdot 2\\times10^{-7}\\ln\\frac{D}{D_s}", `here ${b.x.toFixed(3)} Ω per km`],
      ["The red line is where air breaks down: corona", "E_0 = 21.1\\,m\\left(1 + \\frac{0.301}{\\sqrt{r}}\\right)", `r in cm, m = 0.8 for a weathered wire: ${b.limit.toFixed(1)} kV/cm`],
    ],
  };
}

function useLength() {
  const [kind, setKind] = useState("overhead");
  const [km, setKm] = useState(40);
  const own = charging(kind, km);
  const left = useful(kind, km);
  const done = left === 0 && km <= 75;
  let say;
  if (done) say = { tone: "good", text: `${km} km, and the cable is full before anyone switches on a light. Long undersea links use DC for exactly this reason.` };
  else if (left === 0) say = { tone: "warn", text: `Full long before this. Shorten it until the cable only just fills up.` };
  else say = { tone: "warn", text: `The ${kind === "cable" ? "cable" : "line"} takes ${own.toFixed(0)} A just to charge itself, 50 times a second. ${left.toFixed(0)} A of ${ROOM} are left for customers.` };
  return {
    say,
    left: { title: "Current it needs for itself", chart: (
      <LineChart label={`${own.toFixed(0)} amps`} x={[0, 150]} y={[0, 2000]} xTicks={[0, 50, 100, 150]} yTicks={[0, 500, 1000, 1500, 2000]} xLabel="length (km)" yLabel="current (A)" lines={Object.keys(KINDS).map((k) => ({ points: [[0, 0], [150, charging(k, 150)]], tone: k === kind ? undefined : "ghost" }))} marks={[{ y: ROOM, label: "all it can carry" }]} dots={[{ x: km, y: own }]} />
    ) },
    right: { title: "Current left for customers", chart: (
      <LineChart label={`${left.toFixed(0)} amps left`} x={[0, 150]} y={[0, 1200]} xTicks={[0, 50, 100, 150]} yTicks={[0, 400, 800, 1200]} xLabel="length (km)" yLabel="current (A)" lines={Object.keys(KINDS).map((k) => ({ points: sample((x) => useful(k, x), 0, 150), tone: k === kind ? undefined : "ghost" }))} dots={[{ x: km, y: left }]} />
    ) },
    controls: (
      <>
        <Choice label="Built as" value={kind} options={[["overhead", "Overhead line"], ["cable", "Buried cable"]]} onChange={setKind} />
        <Slider label="Length" value={km} min={10} max={150} step={1} shown={`${km} km`} onChange={setKm} />
      </>
    ),
    goal: { text: "Find the length at which a buried cable has nothing left for customers.", done },
    why: [
      ["Two conductors with something between them make a capacitor", "I_c = \\omega C V", `2π × 50 × ${KINDS[kind] * 1e9} nF × ${km} × 231 kV = ${own.toFixed(0)} A`],
      ["It is a quarter turn away from the useful current", "I = \\sqrt{1000^2 - I_c^2}", `${left.toFixed(0)} A left, if the charging current all comes from one end`],
      ["A cable's metal parts are millimetres apart, not metres", "C = \\frac{2\\pi\\varepsilon}{\\ln(D/r)}", "about 200 nF per km against 12 for an overhead line. Typical values"],
    ],
  };
}

const STEPS = [
  { id: "spacing", tab: "Spacing", q: "How far apart should the wires be?", intro: "Each wire is held back by the magnetic field around it. The closer the three are, the more their fields cancel.", use: useSpacing },
  { id: "bundle", tab: "Bundle", q: "Why use several thin wires?", intro: "At 765 kV the air next to a single wire breaks down. Split the same aluminium into more wires.", use: useBundle },
  { id: "length", tab: "Length", q: "Why aren't all lines buried?", intro: "Every line is also a long capacitor. It must be charged and emptied 50 times a second.", use: useLength },
];

/** One wire or four: the inductance and capacitance of a line, bundles, and why cables stay short. */
export default function WhyFourWires({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
