import { useMemo, useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { average, clips, DROP, output, rectified, smoothed, SUPPLY } from "./maths.js";

const TAU = 2 * Math.PI;

function useOneWay() {
  const [peak, setPeak] = useState(5);
  const [kind, setKind] = useState("1");
  const n = Number(kind);
  const lose = n === 4 ? 2 * DROP : DROP;
  const avg = average(peak, n);
  const done = avg >= 4;
  let say;
  if (avg === 0) say = { tone: "bad", text: `Nothing gets through. ${n === 4 ? "Two diodes in a row need" : "A diode needs"} about ${lose.toFixed(1)} V before ${n === 4 ? "they open" : "it opens"}.` };
  else if (done) say = { tone: "good", text: `${avg.toFixed(1)} V on average. Four diodes turn the lower half over instead of throwing it away.` };
  else if (n === 1) say = { tone: "warn", text: `Only the upper half gets through, so the average is just ${avg.toFixed(1)} V. Half the wave is wasted.` };
  else say = { tone: "warn", text: `Both halves count now, but the average is only ${avg.toFixed(1)} V.` };
  return {
    say,
    left: { title: "What goes in, and what comes out", chart: (
      <LineChart label={`Average ${avg.toFixed(1)} volts out`} x={[0, 40]} y={[-11, 11]} yTicks={[-10, -5, 0, 5, 10]} xLabel="time (ms)" yLabel="volts" lines={[{ points: sample((t) => peak * Math.sin((TAU * t) / 20), 0, 40), tone: "ghost" }, { points: sample((t) => rectified(peak, n, (TAU * t) / 20), 0, 40, 400) }]} marks={avg ? [{ y: avg, label: "average" }] : []} />
    ) },
    right: { title: "Average out, for every input", chart: (
      <LineChart label={`${peak} volts peak in gives ${avg.toFixed(1)} volts average`} x={[0, 10]} y={[0, 6]} xLabel="peak voltage in" yLabel="average voltage out" lines={[{ points: sample((v) => average(v, n === 4 ? 1 : 4), 0, 10), tone: "ghost" }, { points: sample((v) => average(v, n), 0, 10) }]} marks={[{ y: 4, label: "goal" }]} dots={[{ x: peak, y: avg, tone: done ? "good" : "second" }]} />
    ) },
    controls: (
      <>
        <Slider label="Input" value={peak} min={0.5} max={10} step={0.1} shown={`${peak.toFixed(1)} V`} onChange={setPeak} />
        <Choice label="Diodes" value={kind} options={[["1", "One diode"], ["4", "Four, in a bridge"]]} onChange={setKind} />
      </>
    ),
    goal: { text: "Get at least 4 V on average.", done },
    why: [
      ["One diode keeps half the wave", "V_{dc} \\approx \\frac{V_m}{\\pi}", "for a large input, before the diode's own drop"],
      ["A bridge keeps both halves", "V_{dc} \\approx \\frac{2 V_m}{\\pi}", `but the current passes two diodes, which costs ${(2 * DROP).toFixed(1)} V`],
    ],
  };
}

function useSmooth() {
  const [uf, setUf] = useState(50);
  const { points, ripple, spike } = useMemo(() => smoothed(uf * 1e-6), [uf]);
  const done = ripple < 1;
  const load = points.reduce((s, p) => s + p[1], 0) / points.length / SUPPLY.load;
  return {
    say: done
      ? { tone: "good", text: `Nearly steady. The price is on the right: the diodes conduct in short bursts of ${spike.toFixed(1)} A, though the load draws only ${load.toFixed(1)} A.` }
      : { tone: "warn", text: `The voltage still dips by ${ripple.toFixed(1)} V between the humps. A radio on this supply would hum.` },
    left: { title: "The voltage the load gets", chart: (
      <LineChart label={`Dips by ${ripple.toFixed(1)} volts`} x={[0, 40]} y={[0, 14]} yTicks={[0, 5, 10]} xLabel="time (ms)" yLabel="volts" lines={[{ points: sample((t) => rectified(SUPPLY.peak, 4, (TAU * t) / 20), 0, 40, 400), tone: "ghost" }, { points: points.map((p) => [p[0], p[1]]), tone: done ? "good" : "second" }]} />
    ) },
    right: { title: "Current through the diodes", chart: (
      <LineChart label={`Bursts of ${spike.toFixed(1)} amps`} x={[0, 40]} y={[0, 4]} xLabel="time (ms)" yLabel="amps" lines={[{ points: points.map((p) => [p[0], p[2]]), tone: done ? "good" : "second" }]} marks={[{ y: load, label: "what the load uses" }]} />
    ) },
    controls: <Slider label="Capacitor" value={uf} min={50} max={4000} step={50} shown={`${uf} µF`} onChange={setUf} />,
    goal: { text: "Keep the dip under 1 V.", done },
    why: [
      ["Between humps the capacitor feeds the load alone", "\\Delta V \\approx \\frac{I}{2 f C}", `at most ${(load / (2 * SUPPLY.hz * uf * 1e-6)).toFixed(1)} V here. The real dip is smaller, because the next hump arrives early`],
      ["The same charge in less time needs more current", "Q = I_{load}\\,\\frac{T}{2}", "so a bigger capacitor means shorter, taller bursts"],
    ],
  };
}

function useRest() {
  const [rest, setRest] = useState(20);
  const [wiggle, setWiggle] = useState(30);
  const { top, bottom } = clips(rest, wiggle);
  const at = (t) => output(rest + wiggle * Math.sin((TAU * t) / 10));
  const [hi, lo] = [output(rest - wiggle), output(rest + wiggle)];
  const clean = !top && !bottom;
  const done = clean && hi - lo >= 7;
  let say;
  if (top && bottom) say = { tone: "bad", text: "Cut off at both ends. The input is simply too big for a 10 V supply." };
  else if (top) say = { tone: "bad", text: "The top is cut flat. The transistor switches off completely for part of each wave." };
  else if (bottom) say = { tone: "bad", text: "The bottom is cut flat. The transistor is fully open and cannot pull any lower." };
  else if (done) say = { tone: "good", text: `A clean ${(hi - lo).toFixed(1)} V swing. Resting in the middle leaves the most room on both sides.` };
  else say = { tone: "warn", text: `Clean, but the swing is only ${(hi - lo).toFixed(1)} V. There is room for more.` };
  const tone = clean ? (done ? "good" : "second") : "bad";
  return {
    say,
    left: { title: "The output wave", chart: (
      <LineChart label={clean ? "A clean wave" : "The wave is cut flat"} x={[0, 20]} y={[0, 11]} yTicks={[0, 2, 4, 6, 8, 10]} xLabel="time (ms)" yLabel="output (V)" lines={[{ points: sample(at, 0, 20, 400), tone }]} marks={[{ y: output(rest), label: "rests here" }]} />
    ) },
    right: { title: "How the transistor turns current into voltage", chart: (
      <LineChart label={`Moves between ${lo.toFixed(1)} and ${hi.toFixed(1)} volts`} x={[0, 140]} y={[0, 11]} yTicks={[0, 2, 4, 6, 8, 10]} xLabel="current into the base (µA)" yLabel="output (V)" lines={[{ points: sample((b) => output(b), 0, 140, 280), tone: "ghost" }, { points: sample((b) => output(b), Math.max(0, rest - wiggle), Math.min(140, rest + wiggle), 200), tone }]} dots={[{ x: rest, y: output(rest), tone, label: "rests here" }]} />
    ) },
    controls: (
      <>
        <Slider label="Rest at" value={rest} min={5} max={95} step={1} shown={`${rest} µA`} onChange={setRest} />
        <Slider label="Input swing" value={wiggle} min={5} max={60} step={1} shown={`± ${wiggle} µA`} onChange={setWiggle} />
      </>
    ),
    goal: { text: "Get an output swing of at least 7 V, with nothing cut off.", done },
    why: [
      ["A small base current steers a large one", "I_C = \\beta I_B", `100 × ${rest} µA = ${(rest / 10).toFixed(1)} mA`],
      ["The load resistor turns that into a voltage", "V_{out} = V_{CC} - I_C R_C", `10 − ${(rest / 10).toFixed(1)} mA × 1 kΩ = ${output(rest).toFixed(1)} V at rest`],
    ],
  };
}

const STEPS = [
  { id: "one-way", tab: "One way", q: "What does a one-way part do to a wave?", intro: "A diode lets current through in one direction only. The wall socket pushes both ways.", use: useOneWay },
  { id: "smooth", tab: "Smooth", q: "How do you fill the gaps?", intro: "A radio needs steady voltage, not humps. A capacitor stores some at the top and gives it back in between.", use: useSmooth },
  { id: "amplify", tab: "Amplify", q: "Where should a transistor rest?", intro: "Now use the supply. A tiny current into the transistor controls a large one, but only within limits.", use: useRest },
];

/** From wall socket to amplifier: rectifying, smoothing, and biasing one transistor. */
export default function OneWayStreet({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
