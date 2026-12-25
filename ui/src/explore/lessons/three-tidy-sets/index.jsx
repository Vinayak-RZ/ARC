import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { Arrows } from "../spinning-arrows/Arrows.jsx";
import { size } from "../spinning-arrows/maths.js";
import { FAULTS, GRID, PHASES, earthed, mix, split } from "./maths.js";
import { Trio } from "./Trio.jsx";

const TARGET = { back: 0.3, step: 0.2 };
const kA = (a) => (a >= 1000 ? `${(a / 1000).toFixed(1)} kA` : `${Math.round(a)} A`);
const lines = (list, tone, named = true) => list.map((to, i) => ({ to, tone, label: named && size(to) > 0.02 ? PHASES[i] : "" }));

function useMix() {
  const [back, setBack] = useState(0);
  const [step, setStep] = useState(0);
  const now = mix([1, 0], [back, 0], [step, 0]);
  const goal = mix([1, 0], [TARGET.back, 0], [TARGET.step, 0]);
  const miss = Math.max(...now.map((v, i) => size([v[0] - goal[i][0], v[1] - goal[i][1]])));
  const done = miss < 0.04;
  let say;
  if (done) say = { tone: "good", text: "A perfect match. Any three arrows, however lopsided, are only these three tidy sets added together." };
  else if (!back && !step) say = { tone: "warn", text: "Three equal arrows, evenly spread. A healthy system needs only the forward set." };
  else say = { tone: "warn", text: `Not there yet. The worst arrow misses by ${miss.toFixed(2)}.` };
  return {
    say,
    left: { title: "Your mix, over the lopsided set in grey", chart: <Arrows arrows={[...lines(goal, "ghost", false), ...lines(now, "good")]} reach={1.7} label={`Three arrows of length ${now.map((v) => size(v).toFixed(2)).join(", ")}`} /> },
    right: { title: "The three ingredients", chart: <Trio parts={[[1, 0], [back, 0], [step, 0]]} label={`Forward 1, backward ${back}, in step ${step}`} /> },
    controls: (
      <>
        <Slider label="Backward set" value={back} min={0} max={0.6} step={0.02} shown={back.toFixed(2)} onChange={setBack} />
        <Slider label="In-step set" value={step} min={0} max={0.6} step={0.02} shown={step.toFixed(2)} onChange={setStep} />
      </>
    ),
    goal: { text: "Mix the sets until the blue arrows cover the grey ones.", done },
    why: [
      ["Each line is a sum of three", "I_a = I_{1} + I_{2} + I_{0}", "forward is called positive, backward negative, and in step zero sequence"],
      ["To find an ingredient, turn the arrows back and average", "I_{1} = \\tfrac13(I_a + aI_b + a^2I_c),\\quad a = 1\\angle120^\\circ", "with B and C swapped it gives the backward set"],
    ],
  };
}

const NAMES = { three: "All three touch", pair: "B touches C", earth: "A touches earth" };
function useFault() {
  const [fault, setFault] = useState("three");
  const parts = split(FAULTS[fault]);
  const done = fault === "pair";
  const say = {
    three: { tone: "warn", text: "Still balanced, so still only the forward set. It is the easiest fault to work out, and a rare one." },
    pair: { tone: "good", text: "Current goes out on one line and back on the other. Nothing enters the earth, so nothing is in step." },
    earth: { tone: "warn", text: "One line carries everything, and yet all three sets are there, in equal parts. This is the most common fault." },
  }[fault];
  return {
    say,
    left: { title: "Current in the three lines", chart: <Arrows arrows={lines(FAULTS[fault], "good")} reach={1.4} label={NAMES[fault]} /> },
    right: { title: "The same currents, as three sets", chart: <Trio parts={parts} label={`Forward ${size(parts[0]).toFixed(2)}, backward ${size(parts[1]).toFixed(2)}, in step ${size(parts[2]).toFixed(2)}`} /> },
    controls: <Choice label="Fault" value={fault} options={Object.entries(NAMES)} onChange={setFault} />,
    goal: { text: "Find the fault with a backward set but no in-step set.", done },
    why: [
      ["In step means it has to come home through the earth", "I_0 = \\tfrac13(I_a + I_b + I_c) = \\tfrac13 I_n", "so with no path through earth there is no in-step current"],
      ["A line to earth puts the three sets in series", "I_1 = I_2 = I_0 = \\frac{E}{Z_1 + Z_2 + Z_0}", "each set has its own simple circuit, solved like one phase"],
    ],
  };
}

function useEarth() {
  const [r, setR] = useState(0);
  const { amps, lines: v } = earthed(r);
  const up = size(v[2]);
  const done = amps >= 1000 && amps <= 2000;
  let say;
  if (done) say = { tone: "good", text: `${kA(amps)}: small enough to save the machine, large enough for the relay. The price is that the healthy lines rise to ${up.toFixed(1)} times normal, so they need better insulation.` };
  else if (amps > 2000) say = { tone: "bad", text: `${kA(amps)} would burn the machine's steel before a breaker could open.` };
  else say = { tone: "warn", text: `${kA(amps)} is gentle, but the relay may take it for an ordinary load and do nothing.` };
  return {
    say,
    left: { title: "Current when line A touches earth", chart: (
      <LineChart label={`${kA(amps)} with ${r.toFixed(1)} ohms`} x={[0, 10]} y={[0, 12]} xLabel="earth resistor (Ω)" yLabel="fault current (kA)" lines={[{ points: sample((q) => earthed(q).amps / 1000, 0, 10) }]} marks={[{ y: 2, label: "safe for the machine" }, { y: 1 }]} dots={[{ x: r, y: amps / 1000, tone: done ? "good" : amps > 2000 ? "bad" : "second" }]} />
    ) },
    right: { title: "Voltage of each line to earth", chart: <Arrows arrows={[...lines([[1, 0], [-0.5, -Math.sqrt(3) / 2], [-0.5, Math.sqrt(3) / 2]], "ghost", false), ...lines(v, "good")]} reach={1.6} x0={330} label={`Line A at zero, line B at ${size(v[1]).toFixed(2)} and line C at ${up.toFixed(2)} times normal`} /> },
    controls: <Slider label="Earth resistor" value={r} min={0} max={10} step={0.1} shown={`${r.toFixed(1)} Ω`} onChange={setR} />,
    goal: { text: "Keep the current between 1 and 2 kA.", done },
    why: [
      ["The resistor counts three times, because all three in-step currents pass through it", "I_f = \\frac{3E}{Z_1 + Z_2 + Z_0 + 3R}", `3 × ${Math.round(GRID.volts)} ÷ |${(3 * r).toFixed(1)} + j${(3 * GRID.x).toFixed(1)}| = ${kA(amps)}`],
      ["With no earth connection at all, the healthy lines reach the full line voltage", "V_b = \\sqrt3\\,E", "1.73 times normal"],
    ],
  };
}

const STEPS = [
  { id: "mix", tab: "Mix", q: "Can tidy sets make a messy one?", intro: "A fault leaves the three lines unequal, and that is hard to work with. Try to build the messy set from three tidy ones.", use: useMix },
  { id: "fault", tab: "Faults", q: "Which fault needs which set?", intro: "Every kind of fault leaves its own fingerprint in the three sets. This is how a relay tells them apart.", use: useFault },
  { id: "earth", tab: "Earth", q: "How well should you connect to earth?", intro: "An 11 kV generator is joined to earth through a resistor. Line A has just touched earth.", use: useEarth },
];

/** Three tidy sets: symmetrical components, unbalanced faults and neutral earthing. */
export default function ThreeTidySets({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
