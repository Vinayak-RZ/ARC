import { useMemo, useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { STATIONS, cheapest, cost, nextMw, restsAt, ride } from "./maths.js";

const [A, B] = STATIONS;
const LOAD = 300;
const JUMP = 0.1;
const rupees = (x) => `₹${Math.round(x).toLocaleString("en-IN")}`;
const total = (p) => cost(A, p) + cost(B, LOAD - p);

function useCost() {
  const [p, setP] = useState(60);
  const best = cheapest(LOAD);
  const [na, nb] = [nextMw(A, p), nextMw(B, LOAD - p)];
  const extra = total(p) - total(best);
  const done = Math.abs(p - best) <= 6;
  const cheaper = na < nb ? "A" : "B";
  return {
    say: done
      ? { tone: "good", text: `One more megawatt costs about the same from either, ${rupees((na + nb) / 2)}. No swap can save anything now.` }
      : { tone: "warn", text: `The next megawatt costs ${rupees(na)} from A and ${rupees(nb)} from B. Move some work to ${cheaper}: this split wastes ${rupees(extra)} an hour.` },
    left: { title: "What the next megawatt costs", chart: (
      <LineChart label={`Station A ${rupees(na)}, station B ${rupees(nb)}`} x={[0, LOAD]} y={[0, 8000]} xLabel="made by station A (MW), B makes the rest" yLabel="₹ for one more MW" lines={[{ points: sample((q) => nextMw(A, q), 0, LOAD) }, { points: sample((q) => nextMw(B, LOAD - q), 0, LOAD), tone: "second" }]} dots={[{ x: p, y: na, tone: "good", label: "A" }, { x: p, y: nb, tone: "second", label: done ? "" : "B" }]} />
    ) },
    right: { title: "What the whole 300 MW costs", chart: (
      <LineChart label={`${rupees(total(p))} an hour`} x={[0, LOAD]} y={[800, 1500]} xLabel="made by station A (MW)" yLabel="thousand ₹ an hour" lines={[{ points: sample((q) => total(q) / 1000, 0, LOAD), tone: "ghost" }]} dots={[{ x: p, y: total(p) / 1000, tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Station A" value={p} min={0} max={LOAD} step={2} shown={`${p} MW`} onChange={setP} />,
    goal: { text: "The town needs 300 MW. Find the cheapest split.", done },
    why: [
      ["Every extra megawatt costs more than the last", "\\frac{dC}{dP} = b + 2cP", `A: 2000 + 10 × ${p} = ${rupees(na)}`],
      ["The best split makes these equal", "\\frac{dC_1}{dP_1} = \\frac{dC_2}{dP_2} = \\lambda", `at ${best.toFixed(0)} MW and ${(LOAD - best).toFixed(0)} MW, λ = ${rupees(nextMw(A, best))}`],
    ],
  };
}

function useDroop() {
  const [r, setR] = useState(10);
  const droop = r / 100;
  const pts = useMemo(() => ride({ jump: JUMP, droop }, 20), [droop]);
  const tail = pts.slice(-60).map((q) => q[1]);
  const ripple = Math.max(...tail) - Math.min(...tail);
  const rest = restsAt(JUMP, droop);
  const wild = ripple > 0.03;
  const done = !wild && rest >= 49.8;
  let say;
  if (wild) say = { tone: "bad", text: "Too eager. The steam arrives late, so the station keeps correcting a frequency that has already changed." };
  else if (done) say = { tone: "good", text: `It rests at ${rest.toFixed(2)} Hz. A slower grid told the station to open up, with no phone call.` };
  else say = { tone: "warn", text: `It stops falling, but rests at ${rest.toFixed(2)} Hz. The station reacts too gently.` };
  return {
    say,
    left: { title: "Frequency, when 10% more load switches on", chart: (
      <LineChart label={wild ? "The frequency keeps swinging" : `Rests at ${rest.toFixed(2)} hertz`} x={[0, 20]} y={[49, 50.4]} yTicks={[49, 49.2, 49.4, 49.6, 49.8, 50, 50.2]} xLabel="time (s)" yLabel="frequency (Hz)" lines={[{ points: pts, tone: wild ? "bad" : done ? "good" : "second" }]} marks={[{ y: 50, label: "50 Hz" }]} />
    ) },
    right: { title: "The rule the station follows", chart: (
      <LineChart label={`Gives full extra power for a ${r} percent drop`} x={[0, 20]} y={[49, 50.4]} yTicks={[49, 49.2, 49.4, 49.6, 49.8, 50, 50.2]} xLabel="extra power it gives (%)" yLabel="frequency it feels (Hz)" lines={[{ points: [[0, 50], [20, 50 * (1 - 0.2 * droop)]] }]} dots={[{ x: ((50 - rest) / 50 / droop) * 100, y: rest, tone: done ? "good" : wild ? "bad" : "second", label: "rests here" }]} />
    ) },
    controls: <Slider label="Droop" value={r} min={1} max={16} step={0.1} shown={`${r.toFixed(1)}%`} onChange={setR} />,
    goal: { text: "Keep the grid above 49.8 Hz without making it swing.", done },
    why: [
      ["Falling frequency means more load than steam", "2H\\,\\frac{df}{dt} = P_{steam} - P_{load}", "the spinning mass pays the difference first"],
      ["Each station opens in proportion to the drop", "\\Delta f = \\frac{-\\Delta P}{1/R + D}", `R = ${r.toFixed(1)}% leaves ${(50 - rest).toFixed(2)} Hz missing. This is P control, and it always leaves something over`],
    ],
  };
}

function useAgc() {
  const [k, setK] = useState(0);
  const pts = useMemo(() => ride({ jump: JUMP, droop: 0.05, agc: k }), [k]);
  const before = useMemo(() => ride({ jump: JUMP, droop: 0.05 }), []);
  const late = pts.filter((q) => q[0] >= 20);
  const off = Math.max(...late.map((q) => Math.abs(q[1] - 50)));
  const over = Math.max(...pts.map((q) => q[1])) - 50;
  const done = off < 0.02 && over < 0.05;
  let say;
  if (done) say = { tone: "good", text: "Back at 50 Hz, and the stations now supply the whole extra load. Every motor on the grid turns at its proper speed again." };
  else if (over >= 0.05) say = { tone: "warn", text: `It hurries back and shoots ${over.toFixed(2)} Hz past. The control centre must be slower than the stations.` };
  else if (k === 0) say = { tone: "warn", text: "The stations have stopped the fall, but nobody brings the frequency back up." };
  else say = { tone: "warn", text: `Coming back, but still ${off.toFixed(2)} Hz off after 20 seconds.` };
  return {
    say,
    left: { title: "Frequency, with 5% droop and a control centre", chart: (
      <LineChart label={`${off.toFixed(2)} hertz off after 20 seconds`} x={[0, 40]} y={[49.5, 50.3]} yTicks={[49.6, 49.8, 50, 50.2]} xLabel="time (s)" yLabel="frequency (Hz)" lines={[{ points: before, tone: "ghost" }, { points: pts, tone: done ? "good" : "second" }]} marks={[{ y: 50, label: "50 Hz" }]} />
    ) },
    right: { title: "Extra power from the stations", chart: (
      <LineChart label={`${(pts.at(-1)[2] * 100).toFixed(1)} percent more power at the end`} x={[0, 40]} y={[0, 16]} xLabel="time (s)" yLabel="extra power (%)" lines={[{ points: before.map((q) => [q[0], q[2] * 100]), tone: "ghost" }, { points: pts.map((q) => [q[0], q[2] * 100]), tone: done ? "good" : "second" }]} marks={[{ y: 10, label: "extra load" }]} />
    ) },
    controls: <Slider label="Correction" value={k} min={0} max={16} step={0.5} shown={k.toFixed(1)} onChange={setK} />,
    goal: { text: "Bring it back to 50 Hz within 20 seconds, without overshooting.", done },
    why: [
      ["Add up the missing frequency and raise the orders", "\\Delta P_{ref} = -K_i \\int \\Delta f\\,dt", "this is I control, on the scale of a country"],
      ["It is called automatic generation control", "ACE = \\Delta P_{tie} + B\\,\\Delta f", "with neighbours, each area also keeps its promised exchange"],
    ],
  };
}

const STEPS = [
  { id: "cost", tab: "Cost", q: "Which station should make it?", intro: "Station A and station B can both supply the town. Each gets more expensive the harder it works.", use: useCost },
  { id: "droop", tab: "Droop", q: "What happens when a city wakes up?", intro: "Suddenly the grid carries 10% more. No one calls the stations. They only feel the frequency fall.", use: useDroop },
  { id: "agc", tab: "Back to 50", q: "Who brings it back?", intro: "A control centre watches the frequency and slowly raises every station's orders.", use: useAgc },
];

/** Sharing the load: economic dispatch, governor droop and automatic generation control. */
export default function SharingTheLoad({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
