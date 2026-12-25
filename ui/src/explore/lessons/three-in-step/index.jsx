import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { GROUPS, Z, around, between, each, gap } from "./maths.js";
import { Bank, Pair, Tips } from "./Pictures.jsx";

function useTips() {
  const [a, setA] = useState(60);
  const v = between(a);
  const done = Math.abs(v - 400) < 2.5;
  let say;
  if (done) say = { tone: "good", text: `${v.toFixed(0)} V. A third of a turn apart, which is exactly how the three phases are made. So one supply gives 230 V to a lamp and 400 V to a motor.` };
  else say = { tone: "warn", text: `${v.toFixed(0)} V between the two wires, though each is 230 V from neutral. Only the angle decides.` };
  return {
    say,
    left: { title: "Two phases, as arrows", chart: <Tips apart={a} volts={v} /> },
    right: { title: "Voltage between the two wires", chart: (
      <LineChart label={`${v.toFixed(0)} volts at ${a} degrees`} x={[0, 180]} y={[0, 500]} xTicks={[0, 60, 120, 180]} xLabel="angle between them (degrees)" yLabel="voltage (V)" lines={[{ points: sample(between, 0, 180) }]} marks={[{ y: 400, label: "motor" }]} dots={[{ x: a, y: v }]} />
    ) },
    controls: <Slider label="Angle" value={a} min={0} max={180} step={1} shown={`${a}°`} onChange={setA} />,
    goal: { text: "Get the 400 V that a motor needs.", done },
    why: [
      ["The voltage between two wires is one arrow minus the other", "V_{ab} = V_a - V_b", "that is the dashed line between the tips"],
      ["At 120° it is √3 times as long, and turned by 30°", "V_L = \\sqrt3\\,V_{ph}", "1.732 × 230 = 398 V. A delta winding sees this voltage, a star winding sees 230 V. That is where the 30° in the next step comes from"],
    ],
  };
}

function usePair() {
  const [group, setGroup] = useState("Yyn0");
  const [extra, setExtra] = useState(4);
  const i = around(group, extra);
  const same = group === "Dyn11";
  const done = i < 0.05;
  let say;
  if (done) say = { tone: "good", text: "The arrows lie on top of each other, and nothing runs round. Now they can share a load." };
  else if (same) say = { tone: "warn", text: `Same direction, but the second is ${Math.abs(extra)}% ${extra > 0 ? "higher" : "lower"}. ${Math.round(i * 100)}% of full current runs round between them, heating both for nothing.` };
  else say = { tone: "bad", text: `${i.toFixed(1)} times full current, with no load at all. Their outputs point ${30 - GROUPS[group]}° apart, and no voltage setting can close that gap.` };
  return {
    say,
    left: { title: "The same phase from both", chart: <Pair group={group} extra={extra} /> },
    right: { title: "Current running round, with no load", chart: (
      <LineChart label={`${i.toFixed(2)} times full current`} x={[-5, 5]} y={[0, 12]} xTicks={[-5, 0, 5]} yTicks={[0, 2, 4, 6, 8, 10, 12]} xLabel="second one set higher by (%)" yLabel="times full current" lines={Object.keys(GROUPS).map((g) => ({ points: sample((e) => around(g, e), -5, 5), tone: g === group ? undefined : "ghost" }))} marks={[{ y: 1, label: "full load" }]} dots={[{ x: extra, y: i }]} />
    ) },
    controls: (
      <>
        <Choice label="Second one" value={group} options={[["Yyn0", "Yyn0"], ["Dyn1", "Dyn1"], ["Dyn11", "Dyn11"]]} onChange={setGroup} />
        <Slider label="Its voltage" value={extra} min={-5} max={5} step={0.5} shown={`${extra > 0 ? "+" : ""}${extra}%`} onChange={setExtra} />
      </>
    ),
    goal: { text: "Pick and set the second one so that no current runs round.", done },
    why: [
      ["The name says how it is wound, and where its output points", "\\text{Dyn11}", "delta in, star out, neutral brought out, output at 11 on a clock face: 30° ahead"],
      ["Whatever voltage is left between them drives a current", "I = \\frac{|\\Delta V|}{Z_1 + Z_2}", `${(gap(group, extra) * 100).toFixed(1)}% ÷ (${Z * 100}% + ${Z * 100}%) = ${i.toFixed(2)} times full load`],
    ],
  };
}

function useOpen() {
  const [units, setUnits] = useState(3);
  const [load, setLoad] = useState(90);
  const own = each(units, load);
  const done = units === 2 && own <= 100 && load >= 55;
  let say;
  if (done) say = { tone: "good", text: `${load}% of the full load, on two of the three. All three phases still work. Not two thirds, though: that is the price of the missing side.` };
  else if (units === 3) say = { tone: "warn", text: `Each of the three carries ${own.toFixed(0)}% of what it can. Now one of them burns out.` };
  else if (own > 100) say = { tone: "bad", text: `Each of the two is at ${own.toFixed(0)}% and will burn out as well. Shed some load.` };
  else say = { tone: "warn", text: `The town still has all three phases. The two that are left could carry a little more.` };
  return {
    say,
    left: { title: "Three transformers joined in a delta", chart: <Bank units={units} load={load} /> },
    right: { title: "How full each one is", chart: (
      <LineChart label={`${own.toFixed(0)} percent each`} x={[0, 100]} y={[0, 180]} xTicks={[0, 25, 50, 75, 100]} yTicks={[0, 50, 100, 150]} xLabel="load (% of what three can carry)" yLabel="each one (%)" lines={[{ points: [[0, 0], [100, each(3, 100)]], tone: units === 3 ? undefined : "ghost" }, { points: [[0, 0], [100, each(2, 100)]], tone: units === 2 ? undefined : "ghost" }]} marks={[{ y: 100, label: "full" }]} dots={[{ x: load, y: own }]} />
    ) },
    controls: (
      <>
        <Choice label="Working" value={units} options={[[3, "All three"], [2, "Two of them"]]} onChange={setUnits} />
        <Slider label="Load" value={load} min={0} max={100} step={1} shown={`${load}%`} onChange={setLoad} />
      </>
    ),
    goal: { text: "One burns out. Keep as much of the town running as two can carry.", done },
    why: [
      ["In a full delta, two windings share each line's current", "I_{winding} = \\frac{I_L}{\\sqrt3}", "with one side gone, a winding carries the whole line current"],
      ["So two carry √3 times one, not 2 times", "\\frac{\\sqrt3\\,S}{3\\,S} = 57.7\\%", `each one is at ${load}% × √3 = ${(load * Math.sqrt(3)).toFixed(0)}%`],
    ],
  };
}

const STEPS = [
  { id: "tips", tab: "230 or 400", q: "Why is 400 V hiding in a 230 V supply?", intro: "Two phases, each 230 V from neutral. Draw each as an arrow and change the angle between them.", use: useTips },
  { id: "pair", tab: "Side by side", q: "Can two transformers share the work?", intro: "Both turn 11 000 V into 400 V. Before you join them, compare the same phase of each.", use: usePair },
  { id: "open", tab: "One gone", q: "What if one of three burns out?", intro: "Three transformers feed a town, joined in a delta. The town still needs all three phases.", use: useOpen },
];

/** Three in step: line and phase voltage, vector groups in parallel, and the open delta. */
export default function ThreeInStep({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
