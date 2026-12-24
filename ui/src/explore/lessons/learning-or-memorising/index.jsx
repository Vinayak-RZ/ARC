import { useMemo, useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { NOISE, dots, fit, groups, miss, perceptron, truth, wrong } from "./maths.js";

const SEED = 2;
const FRESH = dots(400, 99);
const TWO = groups(24, 3);
const LINES = perceptron(TWO);

/** The line w0 x + w1 y + w2 = 0, drawn well past the edges of the picture. */
function across([a, b, c]) {
  const n = a * a + b * b;
  return [-8, 8].map((t) => [(-c * a) / n + (t * b) / Math.sqrt(n), (-c * b) / n - (t * a) / Math.sqrt(n)]);
}

function useFixes() {
  const [k, setK] = useState(0);
  const last = LINES.length - 1;
  const now = LINES[k];
  const bad = wrong(now.w, TWO);
  const before = k ? wrong(LINES[k - 1].w, TWO) : bad;
  let say;
  if (bad === 0) say = { tone: "good", text: `After ${k} fixes every dot is on its own side. It learned the line only from its mistakes.` };
  else if (k === 0) say = { tone: "warn", text: `The first guess puts ${bad} dots on the wrong side.` };
  else if (bad > before) say = { tone: "warn", text: `Fixing that dot broke others: ${bad} are wrong now. It keeps going anyway.` };
  else say = { tone: "warn", text: `Still ${bad} wrong. Each fix tilts the line a little towards one wrong dot.` };
  return {
    say,
    left: { title: "Blue above the line, orange below", chart: (
      <LineChart label={`Dividing line with ${bad} dots on the wrong side`} x={[-2.2, 2.2]} y={[-2.2, 2.2]} xTicks={[-2, -1, 0, 1, 2]} yTicks={[-2, -1, 0, 1, 2]} xLabel="first measurement" yLabel="second" lines={[{ points: across(now.w), tone: bad ? "second" : "good" }]} dots={TWO.map(([x, y, s]) => ({ x, y, tone: s > 0 ? "good" : "second" }))} />
    ) },
    right: { title: "Dots on the wrong side after each fix", chart: (
      <LineChart label={`${bad} wrong after ${k} fixes`} x={[0, last]} y={[0, 12]} xTicks={LINES.map((_, i) => i)} yTicks={[0, 4, 8, 12]} xLabel="fixes" yLabel="wrong" lines={[{ points: LINES.map((l, i) => [i, wrong(l.w, TWO)]), tone: "ghost" }]} dots={[{ x: k, y: bad, tone: bad ? "second" : "good" }]} />
    ) },
    controls: <Slider label="Fixes" value={k} min={0} max={last} step={1} shown={String(k)} onChange={setK} />,
    goal: { text: "Keep fixing until every dot is on the right side.", done: bad === 0 },
    why: [
      ["When a dot is on the wrong side, nudge the line by that dot", "\\mathbf w \\leftarrow \\mathbf w + y\\,\\mathbf x", "y is +1 for blue and −1 for orange. This is the perceptron"],
      ["If a dividing line exists, it always gets there", "\\text{fixes} \\le \\frac{R^2 \\lVert \\mathbf w^* \\rVert^2}{\\rho^2}", "a wider gap between the groups means fewer fixes"],
    ],
  };
}

function useBend() {
  const [d, setD] = useState(10);
  const data = useMemo(() => dots(12, SEED), []);
  const errs = useMemo(() => Array.from({ length: 10 }, (_, i) => { const f = fit(data, i + 1); return [i + 1, miss(f, data), miss(f, FRESH)]; }), [data]);
  const f = useMemo(() => fit(data, d), [data, d]);
  const [, old, fresh] = errs[d - 1];
  const done = fresh < 0.31;
  let say;
  if (done) say = { tone: "good", text: "It misses some of the dots, and that is right. It found the shape and ignored the noise." };
  else if (d < 3) say = { tone: "warn", text: "Too stiff. It cannot follow the shape, so it is wrong on old and new dots alike." };
  else say = { tone: "warn", text: `Its typical miss is ${old.toFixed(2)} on the dots it saw and ${fresh.toFixed(2)} on new ones. It is learning the noise by heart.` };
  return {
    say,
    left: { title: "Twelve dots, and the curve fitted to them", chart: (
      <LineChart label={`Curve with ${d} bends`} x={[-1, 1]} y={[-2, 2]} xTicks={[-1, -0.5, 0, 0.5, 1]} yTicks={[-2, -1, 0, 1, 2]} xLabel="input" yLabel="output" lines={[{ points: sample(truth, -1, 1), tone: "ghost" }, { points: sample(f, -1, 1, 400), tone: done ? "good" : "second" }]} dots={data.map(([x, y]) => ({ x, y, tone: "good" }))} />
    ) },
    right: { title: "Typical miss: dots it saw, and new ones", chart: (
      <LineChart label={`Miss ${old.toFixed(2)} on seen dots, ${fresh.toFixed(2)} on new dots`} x={[1, 10]} y={[0, 1]} xTicks={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]} xLabel="freedom to bend" yLabel="typical miss" lines={[{ points: errs.map((e) => [e[0], e[1]]) }, { points: errs.map((e) => [e[0], e[2]]), tone: "second" }]} dots={[{ x: d, y: old, tone: "good", label: "seen" }, { x: d, y: fresh, tone: "second", label: "new" }]} />
    ) },
    controls: <Slider label="Bend" value={d} min={1} max={10} step={1} shown={String(d)} onChange={setD} />,
    goal: { text: "Find a curve that does well on dots it has never seen.", done },
    why: [
      ["Two ways to be wrong", "E_{new} = \\text{bias}^2 + \\text{variance} + \\text{noise}", "too stiff is bias, too bendy is variance"],
      ["Nothing can beat the noise itself", "E_{new} \\ge \\sigma^2", `E is the miss squared, so the typical miss stays above ${NOISE.toFixed(2)}. The grey curve is the shape the dots came from`],
    ],
  };
}

const SIZES = Array.from({ length: 45 }, (_, i) => 12 + 2 * i);

function useMore() {
  const [n, setN] = useState(12);
  const data = useMemo(() => dots(n, SEED), [n]);
  const f = useMemo(() => fit(data, 9), [data]);
  const curve = useMemo(() => SIZES.map((m) => { const g = fit(dots(m, SEED), 9); return [m, miss(g, dots(m, SEED)), miss(g, FRESH)]; }), []);
  const [old, fresh] = [miss(f, data), miss(f, FRESH)];
  const done = fresh < 0.3;
  return {
    say: done
      ? { tone: "good", text: "Same bendy curve, but now it cannot bend to every dot. The noise averages out and the shape is left." }
      : { tone: "warn", text: `With ${n} dots it can still bend towards the noise. Its miss is ${old.toFixed(2)} on what it saw, ${fresh.toFixed(2)} on new dots.` },
    left: { title: "The same bendy curve, with more dots to fit", chart: (
      <LineChart label={`Bend 9 fitted to ${n} dots`} x={[-1, 1]} y={[-2, 2]} xTicks={[-1, -0.5, 0, 0.5, 1]} yTicks={[-2, -1, 0, 1, 2]} xLabel="input" yLabel="output" lines={[{ points: sample(truth, -1, 1), tone: "ghost" }, { points: sample(f, -1, 1, 400), tone: done ? "good" : "second" }]} dots={data.map(([x, y]) => ({ x, y, tone: "good" }))} />
    ) },
    right: { title: "Typical miss: dots it saw, and new ones", chart: (
      <LineChart label={`Miss ${old.toFixed(2)} on seen dots, ${fresh.toFixed(2)} on new dots`} x={[12, 100]} y={[0, 1]} xTicks={[12, 40, 60, 80, 100]} xLabel="number of dots" yLabel="typical miss" lines={[{ points: curve.map((e) => [e[0], e[1]]) }, { points: curve.map((e) => [e[0], e[2]]), tone: "second" }]} dots={[{ x: n, y: old, tone: "good", label: "seen" }, { x: n, y: fresh, tone: "second", label: "new" }]} />
    ) },
    controls: <Slider label="Dots" value={n} min={12} max={100} step={2} shown={String(n)} onChange={setN} />,
    goal: { text: "Keep the bendy curve, and make it do well on new dots.", done },
    why: [
      ["The gap between old and new shrinks with more data", "E_{new} - E_{seen} \\approx \\frac{2 d \\sigma^2}{n}", `d is the number of free settings (10 here), n is ${n}`],
      ["The chance of being fooled falls fast", "P(|E_{seen} - E_{new}| > \\epsilon) \\le 2e^{-2\\epsilon^2 n}", "Hoeffding's bound, for one fixed rule and errors between 0 and 1"],
    ],
  };
}

const STEPS = [
  { id: "fixes", tab: "Mistakes", q: "How does it learn a rule?", intro: "Two kinds of dots, and a line that should separate them. It looks for a wrong dot, fixes the line a little, and repeats.", use: useFixes },
  { id: "bend", tab: "Memorising", q: "Is a perfect fit a good fit?", intro: "The dots come from a smooth shape plus some noise. Choose how freely the curve may bend.", use: useBend },
  { id: "more", tab: "More data", q: "What can rescue a bendy curve?", intro: "This curve is free enough to memorise. Leave it that way and give it more dots.", use: useMore },
];

/** Learning or memorising: the perceptron, overfitting, and more data. */
export default function LearningOrMemorising({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
