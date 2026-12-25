import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { A, angle, arrow, crossing, det, DEG, eigen, pair, repeated, RIGHT, times, turn } from "./maths.js";

const WIDE = 1.6475; // the chart is this much wider than tall, so the same scale on both axes keeps angles true
const [STRONG] = eigen();
const deg = (v) => `${Math.round(v)}°`;

/** An arrow from the middle, as one line with a head. */
function shaft([x, y], head = 0.14) {
  const a = Math.atan2(y, x);
  const wing = (s) => [x - head * Math.cos(a + s * 0.45), y - head * Math.sin(a + s * 0.45)];
  return [[0, 0], [x, y], wing(1), [x, y], wing(-1)];
}

function useTurn() {
  const [d, setD] = useState(80);
  const { by, stretch } = turn(d);
  const done = Math.abs(by) < 1.5;
  const out = times(A, arrow(d));
  const move = (x, y) => setD(Math.round(((Math.atan2(y, x) / DEG + 90 + 360) % 180) - 90));
  let say;
  if (done) say = { tone: "good", text: `It comes out ${stretch.toFixed(2)} times as long, and still points the same way. That makes it an eigenvector. There is one more.` };
  else say = { tone: "warn", text: `This arrow comes out ${stretch.toFixed(2)} times as long, and turned ${deg(Math.abs(by))} ${by > 0 ? "anticlockwise" : "clockwise"}.` };
  return {
    say,
    left: { title: "Drag the blue arrow. The matrix answers with the orange one", chart: (
      <LineChart label={`Arrow at ${d} degrees is turned by ${deg(by)}`} x={[-2 * WIDE, 2 * WIDE]} y={[-2, 2]} xTicks={[-3, -2, -1, 0, 1, 2, 3]} yTicks={[-2, -1, 0, 1, 2]} xLabel="" yLabel="" lines={[{ points: shaft(out), tone: "second" }, { points: shaft(arrow(d)) }]} dots={[{ x: arrow(d)[0], y: arrow(d)[1], label: "Arrow", tone: "good", onMove: move }]} />
    ) },
    right: { title: "How far it turns each arrow", chart: (
      <LineChart label={`${deg(by)} at a direction of ${d} degrees`} x={[-90, 90]} y={[-90, 90]} xTicks={[-90, -45, 0, 45, 90]} yTicks={[-90, -45, 0, 45, 90]} xLabel="direction of the arrow (°)" yLabel="turned by (°)" lines={[{ points: sample((q) => turn(q).by, -90, 90, 360) }]} marks={[{ y: 0, label: "not turned" }]} dots={[{ x: d, y: by, tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Direction" value={d} min={-90} max={90} step={1} shown={deg(d)} onChange={setD} />,
    goal: { text: "Find an arrow that the matrix does not turn.", done },
    why: [
      ["Not turned, only stretched", "A\\mathbf{v} = \\lambda\\mathbf{v}", `here A = [1.2, 0.9; 0.4, 1.3]. An arrow it does not turn is only stretched, by λ`],
      ["The stretches come from one equation", "\\det(A - \\lambda I) = \\lambda^2 - 2.5\\lambda + 1.2 = 0", "λ = 1.85 and 0.65"],
    ],
  };
}

function useRepeat() {
  const [from, setFrom] = useState(120);
  const [n, setN] = useState(0);
  const list = repeated(from, 12);
  const at = angle(list[n]);
  const gap = Math.min(Math.abs(at - STRONG.deg), Math.abs(180 - Math.abs(at - STRONG.deg)));
  const done = n > 0 && gap < 1;
  let say;
  if (done) say = { tone: "good", text: `After ${n} rounds it points at ${at.toFixed(0)}°, the strong eigenvector. Try another starting arrow. Nearly all of them end up here.` };
  else if (n === 0) say = { tone: "warn", text: "Multiply once, and feed the answer back in. Then again, and again." };
  else say = { tone: "warn", text: `Now at ${at.toFixed(0)}°. Each round bends it further towards one direction.` };
  return {
    say,
    left: { title: "The arrow after each round, shrunk back to the same length", chart: (
      <LineChart label={`After ${n} rounds it points at ${at.toFixed(0)} degrees`} x={[-1.3 * WIDE, 1.3 * WIDE]} y={[-1.3, 1.3]} xTicks={[-2, -1, 0, 1, 2]} yTicks={[-1, 0, 1]} xLabel="" lines={[...list.slice(0, n).map((v) => ({ points: shaft(v, 0.08), tone: "ghost" })), { points: shaft(list[n], 0.12), tone: done ? "good" : "second" }]} />
    ) },
    right: { title: "Which way it points", chart: (
      <LineChart label={`${at.toFixed(0)} degrees after ${n} rounds`} x={[0, 12]} y={[-90, 180]} yTicks={[-90, 0, 90, 180]} xLabel="rounds" yLabel="direction (°)" lines={[{ points: list.map((v, i) => [i, angle(v)]).slice(0, n + 1), tone: done ? "good" : "second" }]} marks={[{ y: STRONG.deg, label: "strong eigenvector" }]} dots={[{ x: n, y: at, tone: done ? "good" : "second" }]} />
    ) },
    controls: (
      <>
        <Slider label="Rounds" value={n} min={0} max={12} step={1} shown={String(n)} onChange={setN} />
        <Slider label="Starting arrow" value={from} min={-29} max={148} step={1} shown={deg(from)} onChange={setFrom} />
      </>
    ),
    goal: { text: "Keep multiplying until the arrow settles.", done },
    why: [
      ["Any arrow is a mix of the two eigenvectors", "A^n\\mathbf{x} = c_1\\lambda_1^n\\mathbf{v}_1 + c_2\\lambda_2^n\\mathbf{v}_2", "the bigger λ wins, round after round"],
      ["This is why the slowest part of a circuit is all you see in the end", "x(t) = c_1e^{\\lambda_1t}\\mathbf{v}_1 + c_2e^{\\lambda_2t}\\mathbf{v}_2", "in a circuit or a power grid, the λ are its natural modes"],
    ],
  };
}

function useUndo() {
  const [k, setK] = useState(1.2);
  const area = det(pair(k));
  const p = crossing(k);
  const flat = Math.abs(area) < 0.04;
  const [[a, b], [c, d]] = pair(k);
  const box = [[0, 0], [a, c], [a + b, c + d], [b, d], [0, 0]];
  return {
    say: flat
      ? { tone: "good", text: "The square is squashed flat and the lines run side by side. They never meet, so the equations have no single answer." }
      : { tone: "warn", text: `The square became a shape of area ${Math.abs(area).toFixed(2)}, and the lines cross at one point: x = ${p[0].toFixed(1)}, y = ${p[1].toFixed(1)}. That is the answer.` },
    left: { title: "What the matrix does to a square", chart: (
      <LineChart label={`Area ${area.toFixed(2)}`} x={[-0.4, 4.2]} y={[-0.6, 2.19]} xTicks={[0, 1, 2, 3, 4]} yTicks={[0, 1, 2]} xLabel="" lines={[{ points: [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], tone: "ghost" }, { points: box, tone: flat ? "bad" : "good" }]} />
    ) },
    right: { title: "The same matrix as two equations", chart: (
      <LineChart label={flat ? "The two lines are parallel" : `The lines cross at ${p[0].toFixed(1)}, ${p[1].toFixed(1)}`} x={[-4, 4]} y={[-6, 8]} xTicks={[-4, -2, 0, 2, 4]} yTicks={[-4, 0, 4, 8]} xLabel="x" yLabel="y" lines={[{ points: sample((x) => (RIGHT[0] - 1.5 * x) / 0.8, -4, 4) }, { points: Math.abs(k) < 1e-9 ? [[2, -6], [2, 8]] : sample((x) => (RIGHT[1] - 0.6 * x) / k, -4, 4), tone: "second" }]} dots={p && Math.abs(p[0]) < 4 && p[1] > -6 && p[1] < 8 ? [{ x: p[0], y: p[1], label: "answer" }] : []} />
    ) },
    controls: <Slider label="Last number" value={k} min={-0.4} max={1.4} step={0.02} shown={k.toFixed(2)} onChange={setK} />,
    goal: { text: "Change the last number until the equations have no single answer.", done: flat },
    why: [
      ["The area is the determinant", "\\det\\begin{pmatrix} 1.5 & 0.8 \\\\ 0.6 & k \\end{pmatrix} = 1.5k - 0.48", `1.5 × ${k.toFixed(2)} − 0.48 = ${area.toFixed(2)}`],
      ["No area, no way back", "\\mathbf{x} = A^{-1}\\mathbf{b} \\quad\\text{needs}\\quad \\det A \\neq 0", "a simulator says 'singular matrix' when a circuit has a floating part, for exactly this reason"],
    ],
  };
}

const STEPS = [
  { id: "turn", tab: "Turn", q: "Which arrow does it leave alone?", intro: "A matrix is a machine. Put an arrow in, and another comes out, usually longer or shorter and turned.", use: useTurn },
  { id: "repeat", tab: "Repeat", q: "What if you do it again and again?", intro: "Pick any arrow and send it through the same machine many times.", use: useRepeat },
  { id: "undo", tab: "Undo", q: "When can't you go back?", intro: "Two equations with two unknowns are a matrix too. Usually they have exactly one answer.", use: useUndo },
];

/** Arrows that refuse to turn: eigenvectors, repeated multiplication, and singular matrices. */
export default function Matrices({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
