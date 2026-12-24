import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { RIDGE, arrives, bowl, descend, hills, valley } from "./maths.js";

const small = (pts, tone) => pts.map(([x, y]) => ({ x, y, tone }));
const size = (p) => Math.hypot(...p);

function useBowl() {
  const [rate, setRate] = useState(0.1);
  const path = descend(bowl.slope, -2, rate, 12);
  const at = arrives(path, 0.05, bowl.far);
  const wild = rate >= 2;
  const done = at != null && at <= 5;
  let say;
  if (wild) say = { tone: "bad", text: "Every step lands further away than the last. It climbs out of the bowl." };
  else if (rate > 1.02) say = { tone: done ? "good" : "warn", text: `It overshoots and hops from side to side${done ? ", but it still gets there quickly" : ". It takes a long time to calm down"}.` };
  else if (done) say = { tone: "good", text: at === 1 ? "One step, straight to the bottom. That only happens because this bowl is so simple." : `Near the bottom in ${at} steps.` };
  else say = { tone: "warn", text: "Safe, but it creeps. The slope gets gentler near the bottom, so the steps shrink too." };
  return {
    say,
    left: { title: "Each dot is one step", chart: (
      <LineChart label={`Steps on a bowl, ${at == null ? "not there yet" : `there in ${at} steps`}`} x={[-5, 11]} y={[0, 30]} xTicks={[-5, 0, 3, 5, 10]} xLabel="the number being learned" yLabel="error" lines={[{ points: sample(bowl.loss, -5, 11), tone: "ghost" }, { points: path.map((w) => [w, bowl.loss(w)]), tone: wild ? "bad" : "good" }]} dots={small(path.filter((w) => w > -5 && w < 11).map((w) => [w, bowl.loss(w)]), wild ? "bad" : "good")} />
    ) },
    right: { title: "Error after each step", chart: (
      <LineChart label="Error against step number" x={[0, 12]} y={[0, 30]} xTicks={[0, 2, 4, 6, 8, 10, 12]} xLabel="step" yLabel="error" lines={[{ points: path.map((w, k) => [k, bowl.loss(w)]), tone: wild ? "bad" : "good" }]} dots={small(path.map((w, k) => [k, bowl.loss(w)]).filter((p) => p[1] <= 30), wild ? "bad" : "good")} />
    ) },
    controls: <Slider label="Step size" value={rate} min={0.05} max={2.3} step={0.05} shown={rate.toFixed(2)} onChange={setRate} />,
    goal: { text: "Get close to the bottom within 5 steps.", done },
    why: [
      ["Step against the slope", "w \\leftarrow w - \\eta\\,\\frac{dE}{dw}", "this is gradient descent, and η is the learning rate"],
      ["On this bowl every step scales the distance by", "1 - \\eta\\,E''", `1 − ${rate.toFixed(2)} = ${(1 - rate).toFixed(2)}. Beyond −1 it grows, so η must stay below 2 ÷ E''`],
    ],
  };
}

const START = [4, 1];
const ring = (a, b, level) => sample((t) => t, 0, 2 * Math.PI, 120).map(([t]) => [Math.sqrt((2 * level) / a) * Math.cos(t), Math.sqrt((2 * level) / b) * Math.sin(t)]);

function useValley() {
  const [rate, setRate] = useState(0.15);
  const [shape, setShape] = useState("raw");
  const [a, b] = shape === "raw" ? [1, 12] : [12, 12];
  const v = valley(a, b);
  const path = descend(v.slope, START, rate, 10);
  const at = arrives(path, 0.05, size);
  const wild = rate * 12 >= 2;
  let say;
  if (wild) say = { tone: "bad", text: "Too big for the steep direction. It bounces up the walls and away." };
  else if (at != null) say = { tone: "good", text: `There in ${at} step${at === 1 ? "" : "s"}. The valley is now round, so downhill points straight at the bottom.` };
  else if (shape === "raw") say = { tone: "warn", text: rate * 12 > 1.05 ? "It zigzags between the steep walls and makes little progress along the valley." : "It drops to the valley floor, then crawls along it. A bigger step would hit the walls." };
  else say = { tone: "warn", text: "Heading straight for the bottom, but with small steps." };
  const levels = shape === "raw" ? [0.5, 2, 4.5, 8, 14] : [2, 8, 24, 54, 100];
  return {
    say,
    left: { title: "Looking down into the valley", chart: (
      <LineChart label={`Path over the valley, ${at == null ? "not there after 10 steps" : `there in ${at}`}`} x={[-5, 5]} y={[-3, 3]} xLabel="first number" yLabel="second number" lines={[...levels.map((l) => ({ points: ring(a, b, l), tone: "ghost" })), { points: path, tone: wild ? "bad" : at != null ? "good" : "second" }]} dots={[...small(path.filter((p) => Math.abs(p[0]) < 5 && Math.abs(p[1]) < 3), wild ? "bad" : at != null ? "good" : "second"), { x: 0, y: 0, tone: "good", label: "bottom" }]} />
    ) },
    right: { title: "How far is left after each step", chart: (
      <LineChart label="Distance left against step" x={[0, 10]} y={[0, 100]} xTicks={[0, 2, 4, 6, 8, 10]} xLabel="step" yLabel="distance left (%)" lines={[{ points: path.map((p, k) => [k, (size(p) / size(START)) * 100]), tone: wild ? "bad" : at != null ? "good" : "second" }]} marks={[{ y: 5, label: "close enough" }]} />
    ) },
    controls: (
      <>
        <Slider label="Step size" value={rate} min={0.01} max={0.2} step={0.005} shown={rate.toFixed(3)} onChange={setRate} />
        <Choice label="Inputs" value={shape} options={[["raw", "As they came"], ["scaled", "Put on one scale"]]} onChange={setShape} />
      </>
    ),
    goal: { text: "Get close to the bottom within 10 steps.", done: at != null },
    why: [
      ["The steepest direction limits the step", "\\eta < \\frac{2}{\\lambda_{max}}", `2 ÷ 12 = 0.167`],
      ["The shallow one then decides the time", "\\kappa = \\frac{\\lambda_{max}}{\\lambda_{min}}", `${b} ÷ ${a} = ${b / a}. This is the condition number, and scaling the inputs brings it down`],
    ],
  };
}

function useHills() {
  const [from, setFrom] = useState(3);
  const path = descend(hills.slope, from, 0.3, 60);
  const end = path.at(-1);
  const stuck = Math.abs(from - RIDGE) < 0.02;
  const deep = end < 0 && !stuck;
  let say;
  if (stuck) say = { tone: "warn", text: "Balanced on the ridge. The slope here is almost flat, so it hardly moves." };
  else if (deep) say = { tone: "good", text: "It found the deeper dip, because it started on that side of the ridge." };
  else say = { tone: "warn", text: "It stops in the nearer dip. Every direction from there is uphill, so it cannot know there is a better one." };
  return {
    say,
    left: { title: "Drag the starting point", chart: (
      <LineChart label={`Starts at ${from.toFixed(1)}, ends at ${end.toFixed(1)}`} x={[-3.4, 3.4]} y={[0, 5]} xTicks={[-3, -2, -1, 0, 1, 2, 3]} xLabel="the number being learned" yLabel="error" lines={[{ points: sample(hills.loss, -3.4, 3.4), tone: "ghost" }, { points: path.map((w) => [w, hills.loss(w)]), tone: deep ? "good" : "second" }]} dots={[{ x: end, y: hills.loss(end), tone: deep ? "good" : "second", label: "ends" }, { x: from, y: hills.loss(from), tone: "good", label: "start", onMove: (x) => setFrom(x) }]} />
    ) },
    right: { title: "Error after each step", chart: (
      <LineChart label="Error against step" x={[0, 30]} y={[0, 5]} xLabel="step" yLabel="error" lines={[{ points: path.slice(0, 31).map((w, k) => [k, hills.loss(w)]), tone: deep ? "good" : "second" }]} marks={[{ y: hills.loss(-2.1358), label: "best possible" }]} />
    ) },
    controls: <Slider label="Start" value={from} min={-3.4} max={3.4} step={0.02} shown={from.toFixed(1)} onChange={setFrom} />,
    goal: { text: "Choose a start that ends in the deepest dip.", done: deep },
    why: [
      ["It stops wherever the slope is zero", "\\frac{dE}{dw} = 0", "a local minimum, not always the lowest one"],
      ["Only a convex curve makes this safe", "E'' \\ge 0 \\text{ everywhere}", "one bowl, one bottom, and the start does not matter"],
    ],
  };
}

const STEPS = [
  { id: "bowl", tab: "Step size", q: "How big should each step be?", intro: "It cannot see the bowl. It only feels which way is down, takes a step, and feels again.", use: useBowl },
  { id: "valley", tab: "Narrow valley", q: "Why does it zigzag?", intro: "Now there are two numbers to learn, and one matters far more than the other.", use: useValley },
  { id: "hills", tab: "Two dips", q: "Does it always find the best one?", intro: "Real problems have more than one dip. Put the ball down somewhere and let it roll.", use: useHills },
];

/** Rolling downhill: gradient descent, learning rate, conditioning and local minima. */
export default function RollingDownhill({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
