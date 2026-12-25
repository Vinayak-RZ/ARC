import { useMemo, useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { B, column, flips, highestGain, roots, step } from "./maths.js";
import { Table } from "./Table.jsx";

const output = (a, k, lost) => (
  <LineChart label={lost ? "The output runs away" : "The output settles at 1"} x={[0, 12]} y={[-2, 4]} xLabel="time (s)" yLabel="position" lines={[{ points: step(a, k), tone: lost ? "bad" : "good" }]} marks={[{ y: 1, label: "asked for" }]} />
);

function useSigns() {
  const [k, setK] = useState(2);
  const z = useMemo(() => roots(2, k), [k]);
  const lost = z.some((r) => r[0] > 1e-6);
  let say;
  if (lost) say = { tone: "good", text: `It runs away, yet 1, 2, 3 and ${k.toFixed(1)} are all positive. Positive numbers are necessary, but they are not enough.` };
  else if (Math.abs(k - highestGain(2)) < 0.05) say = { tone: "warn", text: "Right on the line. It swings for ever, neither growing nor fading." };
  else if (k > 4.5) say = { tone: "warn", text: "It still settles, but it swings for a long time. Two of the roots are close to the line." };
  else say = { tone: "warn", text: "It settles. All three roots are on the left." };
  return {
    say,
    left: { title: `The roots of s³ + 2s² + 3s + ${k.toFixed(1)}`, chart: (
      <LineChart label={z.map((r) => `${r[0].toFixed(2)}, ${r[1].toFixed(2)}`).join("; ")} x={[-3, 1.5]} y={[-3, 3]} xTicks={[-3, -2, -1, 0, 1]} xLabel="fades (left) or grows (right)" yLabel="swings" bands={[{ from: 0, to: 1.5, tone: "bad", label: "runs away" }]} marks={[{ x: 0 }]} dots={z.map((r) => ({ x: r[0], y: r[1], tone: r[0] > 1e-6 ? "bad" : "good" }))} />
    ) },
    right: { title: "What the motor does when asked to move by 1", chart: output(2, k, lost) },
    controls: <Slider label="Gain, K" value={k} min={0.5} max={10} step={0.1} shown={k.toFixed(1)} onChange={setK} />,
    goal: { text: "Make it run away while every number stays positive.", done: lost },
    why: [
      ["The loop is stable when every root is on the left", "s^3 + 2s^2 + 3s + K = 0", "a cubic is slow to solve by hand, and a fifth power has no formula at all"],
      ["A first quick test", "\\text{any number missing or negative} \\Rightarrow \\text{unstable}", "but all positive does not prove that it is stable"],
    ],
  };
}

function useTable() {
  const [k, setK] = useState(2);
  const n = flips(column(2, k));
  const top = highestGain(2);
  const edge = Math.abs(k - top) < 0.05;
  const lost = k > top + 0.05;
  const done = !lost && !edge && k >= 5.5;
  let say;
  if (edge) say = { tone: "warn", text: "Exactly zero. It swings for ever, neither growing nor fading. This is the edge." };
  else if (lost) say = { tone: "bad", text: `One entry has turned negative. Going down the column the sign changes ${n} times, so ${n} roots are on the right.` };
  else if (done) say = { tone: "good", text: "Close to the edge and still stable. The table gives the limit at once: K must stay below 6." };
  else say = { tone: "warn", text: "Every entry is positive, so it is stable. There is still room for more gain." };
  return {
    say,
    left: { title: "The Routh table", chart: <Table a={2} k={k} /> },
    right: { title: "What the motor does", chart: output(2, k, lost) },
    controls: <Slider label="Gain, K" value={k} min={0.5} max={10} step={0.1} shown={k.toFixed(1)} onChange={setK} />,
    goal: { text: "Use as much gain as you can while the column stays positive.", done },
    why: [
      ["Fill two rows from the equation, then cross-multiply", "b_1 = \\frac{2 \\times 3 - 1 \\times K}{2}", `(6 − ${k.toFixed(1)}) ÷ 2 = ${((6 - k) / 2).toFixed(2).replace("-", "−")}`],
      ["Count sign changes down the first column", "\\text{sign changes} = \\text{roots on the right}", `${n} here, and you never solved the cubic`],
    ],
  };
}

function useRoom() {
  const [a, setA] = useState(2);
  const k = 15;
  const lost = k >= highestGain(a);
  let say;
  if (!lost) say = { tone: "good", text: `Stable with a gain of 15. More damping moved the edge up to K = ${highestGain(a).toFixed(1)}. You changed the rule, not the gain.` };
  else say = { tone: "bad", text: `With this much damping the gain must stay below ${highestGain(a).toFixed(1)}, and you need 15.` };
  return {
    say,
    left: { title: "Stable below the line, for every pair", chart: (
      <LineChart label={`Damping ${a.toFixed(1)}, gain 15, limit ${highestGain(a).toFixed(1)}`} x={[0, 8]} y={[0, 25]} xLabel="damping, a" yLabel="gain, K" areas={[{ points: [[0, 0], [8, 24]], tone: "good" }]} lines={[{ points: [[0, 0], [8, 24]] }]} marks={[{ y: k, label: "the gain you need" }]} dots={[{ x: a, y: k, tone: lost ? "bad" : "good" }]} />
    ) },
    right: { title: "What the motor does", chart: output(a, k, lost) },
    controls: <Slider label="Damping, a" value={a} min={0.5} max={8} step={0.1} shown={a.toFixed(1)} onChange={setA} />,
    goal: { text: "You need a gain of 15. Make it stable.", done: !lost },
    why: [
      ["The table works with letters too", "s^3 + as^2 + 3s + K:\\quad K < 3a", `3 × ${a.toFixed(1)} = ${highestGain(a).toFixed(1)}`],
      ["That is its real use: a rule for the design, not one answer", "a_2a_1 > a_3a_0", `for any cubic, with b = ${B} here`],
    ],
  };
}

const STEPS = [
  { id: "signs", tab: "Signs", q: "Is it enough that every number is positive?", intro: "A motor holds a position. Its behaviour follows from the roots of one equation. Turn up the gain and watch them.", use: useSigns },
  { id: "table", tab: "Table", q: "Can you tell without finding the roots?", intro: "Routh's table needs only multiplying and dividing. Look down the first column.", use: useTable },
  { id: "room", tab: "Design", q: "What if you need more gain than that?", intro: "Leave the damping as a letter, and the table gives you a rule. Now you can choose the damping too.", use: useRoom },
];

/** Stable, without solving it: necessary signs, the Routh table, and a design rule from it. */
export default function TooMuchGain({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
