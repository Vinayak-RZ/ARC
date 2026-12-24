import { useMemo, useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { drop, exact, faultKa, FEED, flows, guesses, LIMIT, size, TOWN } from "./maths.js";
import { Ring } from "./Ring.jsx";

function useFlow() {
  const [gen, setGen] = useState(120);
  const { mw } = flows(gen);
  const worst = Math.max(...mw.map(Math.abs));
  const over = worst > LIMIT + 0.5;
  const done = !over && gen >= 30;
  let say;
  if (over) say = { tone: "bad", text: `The wind farm's line to the town carries ${Math.round(mw[2])} MW, past its limit, while the big station's own line has room to spare. You cannot tell power to use it.` };
  else if (done) say = { tone: "good", text: `Every line is within its limit, with ${gen} MW of free wind. More would overload one line, so grids sometimes have to switch wind farms down.` };
  else say = { tone: "warn", text: "All lines are safe, but you are wasting the wind." };
  return {
    say,
    left: { title: `Each line can carry ${LIMIT} MW`, chart: <Ring mw={mw} limit={LIMIT} gen={gen} station={TOWN - gen} load={TOWN} /> },
    right: { title: "What each line carries", chart: (
      <LineChart label={`At ${gen} megawatts of wind the busiest line carries ${Math.round(worst)}`} x={[0, 150]} y={[0, 140]} xTicks={[0, 30, 60, 90, 120, 150]} xLabel="wind power (MW)" yLabel="MW in the line" lines={[{ points: sample((g) => flows(g).mw[1], 0, 150) , tone: "ghost" }, { points: sample((g) => Math.abs(flows(g).mw[0]), 0, 150, 300), tone: "ghost" }, { points: sample((g) => flows(g).mw[2], 0, 150), tone: over ? "bad" : "good" }]} marks={[{ y: LIMIT, label: "limit" }]} dots={[{ x: gen, y: mw[2], tone: over ? "bad" : "good", label: "wind farm to town" }]} />
    ) },
    controls: <Slider label="Wind" value={gen} min={0} max={150} step={2} shown={`${gen} MW`} onChange={setGen} />,
    goal: { text: "Use at least 30 MW of wind, with no line over its limit.", done },
    why: [
      ["Power flows downhill in angle", "P_{ij} = \\frac{\\delta_i - \\delta_j}{x_{ij}}", "so it takes every path at once, and more of it takes the easier path"],
      ["Balance every bus and solve for the angles", "P = B\\,\\delta", "this quick version is called DC load flow"],
    ],
  };
}

const LOADS = { normal: { p: 1, q: 0.4, x: 0.2 }, heavy: { p: 1.6, q: 0.64, x: 0.2 }, much: { p: 1.8, q: 0.72, x: 0.2 } };
function useGuess() {
  const [n, setN] = useState(0);
  const [kind, setKind] = useState("normal");
  const load = LOADS[kind];
  const list = useMemo(() => guesses(40, load).map(size), [load]);
  const gap = Math.abs(list[n + 1] - list[n]);
  const answer = exact(load);
  const possible = Number.isFinite(answer);
  const done = possible && gap < 0.0005;
  let say;
  if (done) say = { tone: "good", text: `Settled at ${(list[n] * 100).toFixed(1)}% of normal after ${n} guesses. The voltage and the current finally agree with each other.` };
  else if (!possible && n > 3) say = { tone: "bad", text: "It never settles, because there is no answer. No voltage lets this line deliver that much power." };
  else if (n === 0) say = { tone: "warn", text: "First guess: the town gets full voltage. But then the current makes the line drop some of it, so the guess was wrong." };
  else say = { tone: "warn", text: `Better, but this guess still moved by ${(gap * 100).toFixed(1)}%. Use the new voltage to work out a new current, and go again.` };
  const top = kind === "much" ? 0 : 0.5;
  return {
    say,
    left: { title: "The voltage, guess after guess", chart: (
      <LineChart label={`Guess ${n} is ${(list[n] * 100).toFixed(1)} percent`} x={[0, 30]} y={[top * 100, 110]} xLabel="guess number" yLabel="voltage (%)" lines={[{ points: list.slice(0, n + 1).map((v, i) => [i, v * 100]), tone: done ? "good" : possible ? "second" : "bad" }]} marks={possible && done ? [{ y: answer * 100, label: "the answer" }] : []} dots={[{ x: n, y: list[n] * 100, tone: done ? "good" : "second" }]} />
    ) },
    right: { title: "How much each guess still changed", chart: (
      <LineChart label={`This guess is off by ${(gap * 100).toFixed(2)} percent`} x={[0, 30]} y={[0, 20]} xLabel="guess number" yLabel="change (%)" lines={[{ points: list.slice(0, n + 1).map((v, i) => [i, Math.abs(list[i + 1] - v) * 100]), tone: done ? "good" : possible ? "second" : "bad" }]} dots={[{ x: n, y: gap * 100, tone: done ? "good" : "second" }]} />
    ) },
    controls: (
      <>
        <Slider label="Guesses" value={n} min={0} max={30} step={1} shown={String(n)} onChange={setN} />
        <Choice label="Town's load" value={kind} options={[["normal", "Normal"], ["heavy", "Heavy"], ["much", "Too much"]]} onChange={setKind} />
      </>
    ),
    goal: { text: "Keep guessing until the voltage stops changing.", done },
    why: [
      ["The current depends on the voltage, and the voltage on the current", "I = \\left(\\frac{S}{V}\\right)^{*}, \\qquad V = 1 - jX I", "so there is no direct way to solve it for a real grid"],
      ["Put each answer back in as the next guess", "V^{(k+1)} = 1 - jX \\left(\\frac{S}{V^{(k)}}\\right)^{*}", "Gauss-Seidel. Newton-Raphson takes smarter steps and needs only a few"],
    ],
  };
}

function useFault() {
  const [r, setR] = useState(0);
  const ka = faultKa(3, r);
  const sag = drop(r);
  const safe = ka < 25;
  const bright = sag < 10;
  const done = safe && bright;
  let say;
  if (done) say = { tone: "good", text: `${ka.toFixed(1)} kA, which the breaker can stop. In normal use the coil costs little voltage.` };
  else if (!safe) say = { tone: "bad", text: `${ka.toFixed(1)} kA would flow into a short circuit, and the breaker can only stop 25 kA. It could explode.` };
  else say = { tone: "warn", text: `The fault is tame now, but on an ordinary day the voltage sags by ${sag.toFixed(1)}%. Too much coil.` };
  return {
    say,
    left: { title: "Current into a short circuit", chart: (
      <LineChart label={`${ka.toFixed(1)} kiloamps`} x={[0, 15]} y={[0, 40]} xLabel="added coil (% reactance)" yLabel="fault current (kA)" lines={[{ points: sample((k) => faultKa(3, k), 0, 15) }]} marks={[{ y: 25, label: "breaker's limit" }]} dots={[{ x: r, y: ka, tone: safe ? "good" : "bad" }]} />
    ) },
    right: { title: "Voltage lost on an ordinary day", chart: (
      <LineChart label={`${sag.toFixed(1)} percent lost`} x={[0, 15]} y={[0, 16]} xLabel="added coil (% reactance)" yLabel="voltage lost (%)" lines={[{ points: sample(drop, 0, 15) }]} marks={[{ y: 10, label: "most we accept" }]} dots={[{ x: r, y: sag, tone: bright ? "good" : "bad" }]} />
    ) },
    controls: <Slider label="Added coil" value={r} min={0} max={15} step={0.5} shown={`${r.toFixed(1)}%`} onChange={setR} />,
    goal: { text: "Keep the fault under 25 kA, and lose less than 10% of the voltage.", done },
    why: [
      ["Only the reactance in the way limits a fault", "I_f = \\frac{S}{\\sqrt{3}\\,V \\cdot X_{pu}}", `three feeds of ${FEED.mva} MVA, each behind ${(FEED.pct + r).toFixed(1)}%`],
      ["The same reactance drops voltage every day", "\\Delta V \\approx X_{pu} \\sin\\varphi", "at full load and a power factor of 0.8, where sin φ = 0.6"],
    ],
  };
}

const STEPS = [
  { id: "flow", tab: "Two roads", q: "Who chooses the way?", intro: "A big station and a wind farm feed one town. Three lines join them. Decide how much wind to use.", use: useFlow },
  { id: "guess", tab: "Guessing", q: "How does a computer find the voltage?", intro: "One line, one town. To know the current you need the voltage. To know the voltage you need the current.", use: useGuess },
  { id: "fault", tab: "A short circuit", q: "What if a tree falls on the line?", intro: "Three transformers feed one busbar. The stronger the supply, the worse the short circuit. A coil in each feed holds it back.", use: useFault },
];

/** A town with two roads: power flow in a ring, iterative load flow, and limiting fault current. */
export default function ThreeBuses({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
