import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { DIRECT, STAR, empty, filled, ringLines, three, ybus } from "./maths.js";
import { Dots, Junction, Table, Towns } from "./Pictures.jsx";

function useTable() {
  const [ab, setAb] = useState(2);
  const y = three(ab);
  const done = y[1][1] === 9;
  let say;
  if (done) say = { tone: "good", text: `B now reads 9: the ${ab} from A plus the 3 from C. Each number on the diagonal adds up the lines that end in that town.` };
  else say = { tone: "warn", text: ab ? `One line changed, and only four numbers moved: two on the diagonal, and −${ab} where A meets B.` : "No line, so there is a 0 where A meets B. The table is a map." };
  return {
    say,
    left: { title: "Three towns. Numbers say how strong a line is", chart: <Towns ab={ab} /> },
    right: { title: "The same grid, as a table", chart: <Table y={y} /> },
    controls: <Slider label="Line A to B" value={ab} min={0} max={10} step={1} shown={String(ab)} onChange={setAb} />,
    goal: { text: "Make the number for town B (row B, column B) read 9.", done },
    why: [
      ["This table has a name: Ybus", "\\mathbf I = Y_{bus}\\,\\mathbf V", "row B says how much current B needs, for any voltages"],
      ["You can write it down just by looking", "Y_{ii} = \\sum_j y_{ij}, \\qquad Y_{ij} = -y_{ij}", `for B: ${ab} + 3 = ${ab + 3}. Real entries are complex. Here we show only their size`],
    ],
  };
}

function useSparse() {
  const [n, setN] = useState(8);
  const share = empty(n);
  const done = share >= 0.9 - 1e-9 && n <= 44;
  let say;
  if (done) say = { tone: "good", text: `${n} towns, and nine numbers in ten are 0. For ten thousand towns it is 99.96%. So a computer keeps only the lines, and finds the voltages without ever inverting the table.` };
  else if (share < 0.9) say = { tone: "warn", text: `${Math.round(share * 100)}% of the table is empty. A town is joined to 3 others, however big the country is.` };
  else say = { tone: "warn", text: `${Math.round(share * 100)}% empty. You passed the mark with fewer towns.` };
  return {
    say,
    left: { title: "The table for a bigger grid", chart: <Dots y={ybus(n, ringLines(n))} /> },
    right: { title: "How many numbers", chart: (
      <LineChart label={`${filled(n)} numbers of ${n * n}`} x={[0, 60]} y={[0, 3600]} xTicks={[0, 20, 40, 60]} yTicks={[0, 1000, 2000, 3000]} xLabel="towns" yLabel="numbers" lines={[{ points: Array.from({ length: 61 }, (_, i) => [i, i * i]), tone: "ghost" }, { points: [[0, 0], [60, 240]] }]} dots={[{ x: n, y: n * n, label: "in the table", tone: "second" }, { x: n, y: filled(n), label: n > 24 ? "not zero" : undefined }]} />
    ) },
    controls: <Slider label="Towns" value={n} min={6} max={60} step={2} shown={String(n)} onChange={setN} />,
    goal: { text: "How many towns make the table 90% empty?", done },
    why: [
      ["Each row has one number for the town and one for each line", "\\text{filled} = \\frac{4n}{n^2} = \\frac{4}{n}", `4 ÷ ${n} = ${(400 / n).toFixed(0)}% filled`],
      ["The inverse of the table is full", "Z_{bus} = Y_{bus}^{-1}", "every town feels every other one, so no number in it is 0. That is why big grids are solved step by step, not inverted"],
    ],
  };
}

function useForget() {
  const [y, setY] = useState(4);
  const done = Math.abs(y - DIRECT) < 0.05;
  let say;
  if (done) say = { tone: "good", text: `${y.toFixed(1)}. B gets the same current as before, and the junction is gone from the table. Studies of one city shrink the rest of the country like this.` };
  else say = { tone: "warn", text: `With 1 V at A, your line sends ${y.toFixed(1)} to B. Through the junction it was ${DIRECT.toFixed(1)}. ${y > DIRECT ? "Too strong." : "Too weak."}` };
  return {
    say,
    left: { title: "Three lines meet where nobody lives", chart: <Junction star={STAR} yours={y} /> },
    right: { title: "Current into B, with 1 V at A", chart: (
      <LineChart label={`Your line gives ${y.toFixed(1)}, the junction gave ${DIRECT.toFixed(1)}`} x={[0, 6]} y={[0, 6]} xLabel="strength of your line" yLabel="current into B" lines={[{ points: [[0, 0], [6, 6]] }]} marks={[{ y: DIRECT, label: "through the junction" }]} dots={[{ x: y, y }]} />
    ) },
    controls: <Slider label="Direct line" value={y} min={0} max={6} step={0.1} shown={y.toFixed(1)} onChange={setY} />,
    goal: { text: "Find the direct line that does the junction's job between A and B.", done },
    why: [
      ["Share each pair out by the total", "y_{AB} = \\frac{y_A\\,y_B}{y_A + y_B + y_C}", `${STAR[0]} × ${STAR[1]} ÷ ${STAR.reduce((a, b) => a + b, 0)} = ${DIRECT.toFixed(1)}. A to C and B to C get a line each in the same way`],
      ["For any number of towns, it is one line of matrix algebra", "Y' = Y_{AA} - Y_{AB}\\,Y_{BB}^{-1}\\,Y_{BA}", "Kron reduction. It is exact as long as no current is taken at the junction"],
    ],
  };
}

const STEPS = [
  { id: "table", tab: "Table", q: "What do the numbers mean?", intro: "Every line in the grid leaves its mark in a table. Change one line and see which numbers move.", use: useTable },
  { id: "sparse", tab: "Bigger", q: "Won't the table get enormous?", intro: "Let the country grow. A square is drawn only where the number isn't 0.", use: useSparse },
  { id: "forget", tab: "Shrink", q: "Can you leave a place out?", intro: "Nobody uses power at the junction. Replace it by direct lines. You find the one from A to B.", use: useForget },
];

/** A grid made of numbers: the bus admittance matrix, why it is sparse, and Kron reduction. */
export default function GridAsNumbers({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
