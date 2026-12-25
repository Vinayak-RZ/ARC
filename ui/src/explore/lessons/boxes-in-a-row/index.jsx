import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { FOREVER, TRAP, heard, ladder, pair, share, through, zeroAt } from "./maths.js";
import { Row, Two } from "./Pictures.jsx";

function usePair() {
  const [k, setK] = useState(1);
  const out = share(pair(k));
  const done = out >= 0.2425;
  let say;
  if (done) say = { tone: "good", text: `${(out * 10).toFixed(2)} V, almost the quarter you expected. The second box now takes so little current that the first hardly notices it.` };
  else say = { tone: "warn", text: `Half of a half should be 2.5 V. You get ${(out * 10).toFixed(2)} V, because the second box draws current from the first and pulls it down.` };
  return {
    say,
    left: { title: "Each box alone gives half", chart: <Two k={k} out={out} /> },
    right: { title: "What comes out of both", chart: (
      <LineChart label={`${(out * 10).toFixed(2)} volts`} x={[1, 20]} y={[1.8, 2.8]} xTicks={[1, 5, 10, 15, 20]} yTicks={[1.8, 2, 2.2, 2.4, 2.6, 2.8]} xLabel="resistors of the second box (k)" yLabel="output (V)" lines={[{ points: sample((v) => share(pair(v)) * 10, 1, 20) }]} marks={[{ y: 2.5, label: "half of a half" }]} dots={[{ x: k, y: out * 10 }]} />
    ) },
    controls: <Slider label="Second box" value={k} min={1} max={20} step={1} shown={`${k} k`} onChange={setK} />,
    goal: { text: "Get within 3% of a true quarter.", done },
    why: [
      ["So you can't just multiply ½ by ½", "\\frac{V_2}{V_1} = \\frac{1}{4 + 1/k}", `with k = ${k}: 1 ÷ ${(1 / out).toFixed(2)}. The rule of thumb: make the next stage ten times bigger`],
      ["Four numbers for each box do multiply", "\\begin{bmatrix}V_1\\\\I_1\\end{bmatrix} = \\begin{bmatrix}A&B\\\\C&D\\end{bmatrix}\\begin{bmatrix}V_2\\\\-I_2\\end{bmatrix}", `the pair has A = ${pair(k)[0].toFixed(2)}, and V₂ = V₁ ÷ A. They carry the current along, not just the voltage`],
    ],
  };
}

function useRow() {
  const [n, setN] = useState(1);
  const z = ladder(n);
  const off = Math.abs(z / FOREVER - 1);
  const done = off < 0.01 && n === 3;
  let say;
  if (done) say = { tone: "good", text: `Three boxes already feel like a million: ${z.toFixed(3)} against ${FOREVER.toFixed(3)}. The far end is too far away to matter.` };
  else if (n > 3) say = { tone: "warn", text: `Within ${(off * 100).toPrecision(1)}% of forever. Fewer would do.` };
  else say = { tone: "warn", text: `${z.toFixed(3)} kΩ. Add another box and it still changes.` };
  return {
    say,
    left: { title: "What an ohmmeter feels at the front", chart: <Row n={n} ohms={z} /> },
    right: { title: "Adding more boxes", chart: (
      <LineChart label={`${z.toFixed(3)} kilohms with ${n} boxes`} x={[1, 10]} y={[1.5, 2.1]} xTicks={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]} yTicks={[1.5, 1.6, 1.7, 1.8, 1.9, 2]} xLabel="boxes" yLabel="at the front (kΩ)" lines={[{ points: Array.from({ length: 10 }, (_, i) => [i + 1, ladder(i + 1)]) }]} marks={[{ y: FOREVER, label: "forever" }]} dots={[{ x: n, y: z }]} />
    ) },
    controls: <Slider label="Boxes" value={n} min={1} max={10} step={1} shown={String(n)} onChange={setN} />,
    goal: { text: "How few boxes come within 1% of an endless row?", done },
    why: [
      ["Each box is 1 k along, then 1 k down", "Z_{n+1} = 1 + \\frac{Z_n}{1 + Z_n}", "2, then 5/3, then 13/8. In real life the boxes are short pieces of a cable"],
      ["An endless row doesn't change if you add one more", "Z = 1 + \\frac{Z}{1 + Z} \\Rightarrow Z = \\frac{1 + \\sqrt5}{2}", "1.618, the golden ratio. For a real line this is its characteristic impedance"],
    ],
  };
}

function useTrap() {
  const [uf, setUf] = useState(2);
  const left = through(uf, 50);
  const f0 = zeroAt(uf);
  const done = left < 0.05;
  let say;
  if (done) say = { tone: "good", text: `The hum is gone and the tune is untouched. At ${f0.toFixed(0)} Hz the coil and capacitor cancel, and short the hum to ground.` };
  else say = { tone: "warn", text: `${Math.round(left * 100)}% of the hum gets through. Your trap sits at ${f0.toFixed(0)} Hz, and the hum is at 50.` };
  return {
    say,
    left: { title: "The sound, before and after", chart: (
      <LineChart label={`${Math.round(left * 100)} percent of the hum is left`} x={[0, 40]} y={[-1.6, 1.6]} yTicks={[-1, 0, 1]} xLabel="time (ms)" yLabel="signal" lines={[{ points: sample((ms) => heard(null, ms / 1000), 0, 40, 400), tone: "ghost" }, { points: sample((ms) => heard(uf, ms / 1000), 0, 40, 400) }]} />
    ) },
    right: { title: "What gets through, at every frequency", chart: (
      <LineChart label={`The trap is at ${f0.toFixed(0)} hertz`} x={[10, 100]} y={[0, 110]} xTicks={[10, 25, 50, 75, 100]} yTicks={[0, 25, 50, 75, 100]} xLabel="frequency (Hz)" yLabel="gets through (%)" lines={[{ points: sample((hz) => through(uf, hz) * 100, 10, 100, 400) }]} dots={[{ x: 50, y: left * 100, label: "hum", tone: "second" }]} />
    ) },
    controls: <Slider label="Capacitor" value={uf} min={0.5} max={3} step={0.01} shown={`${uf.toFixed(2)} µF`} onChange={setUf} />,
    goal: { text: "Silence the 50 Hz hum: less than 5% left.", done },
    why: [
      ["Output over input, for every frequency, is a network function", "\\frac{V_2}{V_1} = \\frac{s^2LC + sR_wC + 1}{s^2LC + s(R + R_w)C + 1}", `L = ${TRAP.l} H, R = 1 kΩ, and the coil's own wire R_w = ${TRAP.wire} Ω`],
      ["Where the top is zero, nothing gets out", "f_0 = \\frac{1}{2\\pi\\sqrt{LC}}", `here ${f0.toFixed(1)} Hz. This is a zero, and the bottom gives the poles`],
      ["A little is always left", "\\frac{R_w}{R + R_w}", "20 ÷ 1020 = 2%, because a real coil has resistance"],
    ],
  };
}

const STEPS = [
  { id: "pair", tab: "Two", q: "Is half of a half a quarter?", intro: "Each of these boxes gives out half of what you put in. Join them and put in 10 V.", use: usePair },
  { id: "row", tab: "Many", q: "What does an endless row feel like?", intro: "Keep adding the same box at the far end, and measure at the front.", use: useRow },
  { id: "trap", tab: "Trap", q: "Can a box remove just one note?", intro: "A recording has mains hum on it. A coil and a capacitor across the output can swallow one frequency.", use: useTrap },
];

/** Boxes in a row: two-port networks, characteristic impedance, and the zeros of a network function. */
export default function BoxesInARow({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
