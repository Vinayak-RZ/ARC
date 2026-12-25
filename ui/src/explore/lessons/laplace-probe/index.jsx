import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { amounts, area, output, parts, product, rule, whole, FADE } from "./maths.js";

const num = (v, d = 2) => v.toFixed(d).replace("-", "−");

function useProbe() {
  const [s, setS] = useState(1);
  const a = area(s);
  const done = Math.abs(s + FADE) < 0.02;
  const pts = sample((t) => product(s, t), 0, 10);
  let say;
  if (done) say = { tone: "good", text: "The probe grows exactly as fast as the signal fades. The product never dies, so the area never ends. This s is the signal's pole." };
  else if (s < -FADE) say = { tone: "bad", text: "The probe now grows faster than the signal fades, so the product runs away. You have gone past the pole." };
  else say = { tone: "warn", text: `The product dies out, and the area under it is ${num(a)}. That number is the transform at s = ${num(s)}.` };
  return {
    say,
    left: { title: "The signal in grey, and signal × probe", chart: (
      <LineChart label={Number.isFinite(a) ? `Area ${num(a)}` : "The area has no end"} x={[0, 10]} y={[0, 2]} xLabel="time (s)" areas={[{ points: pts, tone: done || Number.isFinite(a) ? "good" : "bad" }]} lines={[{ points: sample((t) => product(0, t), 0, 10), tone: "ghost" }, { points: pts, tone: Number.isFinite(a) || done ? "good" : "bad" }]} />
    ) },
    right: { title: "The area, for every probe", chart: (
      <LineChart label={`F of ${num(s)} is ${Number.isFinite(a) ? num(a) : "endless"}`} x={[-1, 2]} y={[0, 10]} xTicks={[-1, -0.5, 0, 0.5, 1, 1.5, 2]} xLabel="s" yLabel="F(s)" lines={[{ points: sample((q) => Math.min(60, area(q)), -FADE + 0.01, 2, 400) }]} marks={done ? [{ x: -FADE, label: "pole" }] : []} dots={Number.isFinite(a) ? [{ x: s, y: a, tone: "second" }] : []} />
    ) },
    controls: <Slider label="Probe, s" value={s} min={-0.8} max={2} step={0.05} shown={num(s)} onChange={setS} />,
    goal: { text: "Find the probe that exactly cancels the fading.", done },
    why: [
      ["Multiply by a probe, and add up for ever", "F(s) = \\int_0^\\infty x(t)\\,e^{-st}\\,dt", "the grey signal is x(t) = e^(−0.5t)"],
      ["The result is one simple fraction", "F(s) = \\frac{1}{s + 0.5}", "endless at s = −0.5, which is how fast the signal fades"],
    ],
  };
}

function useZero() {
  const [z, setZ] = useState(3);
  const { slow, fast } = amounts(z);
  const done = Math.abs(slow) < 0.01;
  let say;
  if (done) say = { tone: "good", text: "The zero sits exactly on the slow pole and cancels it. Only the fast part is left, and the signal is over in one second." };
  else say = { tone: "warn", text: `This signal is ${num(slow)} of a slow part plus ${num(fast)} of a fast part. The slow one is the tail you see.` };
  return {
    say,
    left: { title: "The signal, and its two parts in grey", chart: (
      <LineChart label={`Slow part ${num(slow)}, fast part ${num(fast)}`} x={[0, 5]} y={[-1, 2]} xLabel="time (s)" lines={[0, 1].map((i) => ({ points: sample((t) => parts(z, t)[i], 0, 5), tone: "ghost" })).concat([{ points: sample((t) => whole(z, t), 0, 5), tone: done ? "good" : "second" }])} />
    ) },
    right: { title: "How much of each part", chart: (
      <LineChart label={`Zero at minus ${num(z, 1)}`} x={[0, 6]} y={[-1, 2]} xLabel="zero at s = −z, for z of" yLabel="amount" lines={[{ points: [[0, amounts(0).slow], [6, amounts(6).slow]], tone: "second" }, { points: [[0, amounts(0).fast], [6, amounts(6).fast]] }]} marks={[{ y: 0 }]} dots={[{ x: z, y: slow, tone: "second", label: "slow" }, { x: z, y: fast, label: "fast" }]} />
    ) },
    controls: <Slider label="Zero, z" value={z} min={0} max={6} step={0.1} shown={num(z, 1)} onChange={setZ} />,
    goal: { text: "Move the zero until the slow tail is gone.", done },
    why: [
      ["Poles say which parts there are. Zeros say how much of each", "\\frac{s + z}{(s+1)(s+4)} = \\frac{A}{s+1} + \\frac{B}{s+4}", `A = ${num(slow)} and B = ${num(fast)}`],
      ["Cover up one pole, and put its value in the rest", "A = \\left.\\frac{s + z}{s + 4}\\right|_{s=-1} = \\frac{z - 1}{3}", "this is all that partial fractions do"],
    ],
  };
}

function useEnd() {
  const [p, setP] = useState(-1.5);
  const said = rule(p);
  const lost = p > 0;
  let say;
  if (lost) say = { tone: "good", text: `The rule calmly says ${num(said, 1)}, and the signal runs away. You found the trap: check that every pole is on the left before you use the rule.` };
  else say = { tone: "warn", text: `The rule says it ends at ${num(said)}, and it does. No need to work out the whole signal.` };
  return {
    say,
    left: { title: "What really happens", chart: (
      <LineChart label={lost ? "The signal runs away" : `It settles at ${num(said)}`} x={[0, 10]} y={[-4, 8]} xLabel="time (s)" lines={[{ points: sample((t) => output(p, t), 0, 10), tone: lost ? "bad" : "good" }]} marks={[{ y: Math.min(7, Math.max(-3.9, said)), label: Math.abs(said) > 7 ? `the rule says ${num(said, 0)}, off the chart` : "what the rule says" }]} />
    ) },
    right: { title: "What the rule says, for every pole", chart: (
      <LineChart label={`${num(said)} with the pole at ${num(p)}`} x={[-3, 1]} y={[-4, 8]} xLabel="pole" yLabel="end value" bands={[{ from: 0, to: 1, tone: "bad", label: "wrong here" }]} lines={[{ points: sample(rule, -3, -0.1) }, { points: sample(rule, 0.1, 1), tone: "bad" }]} dots={[{ x: p, y: said, tone: lost ? "bad" : "good" }]} />
    ) },
    controls: <Slider label="Pole" value={p} min={-2.95} max={0.95} step={0.1} shown={num(p)} onChange={setP} />,
    goal: { text: "Make the rule give a wrong answer.", done: lost },
    why: [
      ["The end of a signal, straight from its transform", "\\lim_{t\\to\\infty} y(t) = \\lim_{s\\to 0} sY(s)", `here sY(s) = 1/(s − p), so the rule gives ${num(said)}`],
      ["It only holds if the signal settles", "y(t) = \\frac{e^{pt} - 1}{p}", "with p above zero this grows for ever"],
    ],
  };
}

const STEPS = [
  { id: "probe", tab: "Probe", q: "What is it looking for?", intro: "The transform multiplies a signal by a probe and adds up the area. The probe can fade, stay flat, or grow. You choose with s.", use: useProbe },
  { id: "zero", tab: "Parts", q: "What do zeros do?", intro: "This signal has two poles, so it has two parts: one that fades slowly and one that fades fast.", use: useZero },
  { id: "end", tab: "The end", q: "Where will it end up?", intro: "There is a short rule for the final value of a signal. It is quick, and it has a trap.", use: useEnd },
];

/** What a pole really is: the Laplace transform as a probe, partial fractions, and the final value rule. */
export default function LaplaceProbe({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
