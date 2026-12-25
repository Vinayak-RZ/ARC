import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { BoostCircuit, BuckCircuit } from "./charts.jsx";
import { boostOut, buckAtLoad, buckOut, buckRipple, currentPoints, isClosed, squarePoints, touchLoad } from "./maths.js";
import { sayDown, sayLight, sayRipple, sayUp } from "./say.js";

const VIN = 12;
const FIVE = 5 / 12; // the duty that gives 5 V from 12 V
const F = 100e3;
const LOAD = 2; // amps
const L_LIGHT = 30e-6;
const US = 1e6;
const micro = (pts) => pts.map(([t, v]) => [t * US, v]);
const pct = (d) => `${Math.round(d * 100)}%`;

function useDown() {
  const [duty, setDuty] = useState(0.7);
  const [t, setT] = useState(3);
  const vout = buckOut(VIN, duty);
  const closed = isClosed(t / US, duty, F);
  const wave = micro(squarePoints(VIN, 0, duty, F, 30e-6));
  return {
    say: sayDown({ duty, vin: VIN, vout }),
    left: { title: closed ? "Where the current goes: switch closed" : "Where the current goes: switch open", chart: <BuckCircuit closed={closed} /> },
    right: {
      title: "Voltage after the switch. Drag the dot",
      chart: (
        <LineChart
          x={[0, 30]} y={[0, 16]} yTicks={[0, 4, 8, 12, 16]} xLabel="time (µs)" yLabel="volts" areas={[{ points: wave }]} lines={[{ points: wave }]}
          marks={[{ y: vout, label: `average ${vout.toFixed(1)} V` }]} dots={[{ x: t, y: closed ? VIN : 0, label: closed ? "closed" : "open", onMove: (x) => setT(Math.min(29.9, x)) }]}
          label="Voltage after the switch against time"
        />
      ),
    },
    controls: <Slider label="Time closed" value={duty} min={0} max={1} step={0.01} shown={pct(duty)} onChange={setDuty} />,
    goal: { text: "Make 5 V, enough to charge a phone, from the 12 V source.", done: Math.abs(vout - 5) < 0.1 },
    why: [
      ["Average output of a buck converter", "V_o = D\\,V_{in}", `D is the duty ratio: ${duty.toFixed(2)} × ${VIN} V = ${vout.toFixed(1)} V`],
      ["Why the inductor passes the average", "\\overline{v_L} = 0", "in steady operation its current ends each cycle where it began, so its average voltage is zero"],
    ],
  };
}

function useRipple() {
  const [uH, setUH] = useState(30);
  const [kHz, setKHz] = useState(100);
  const [L, f] = [uH / 1e6, kHz * 1000];
  const swing = buckRipple(VIN, FIVE, L, f);
  const push = micro(squarePoints(VIN - 5, -5, FIVE, f, 40e-6));
  return {
    say: sayRipple({ swing, amps: LOAD, kHz }),
    left: {
      title: "Voltage across the inductor",
      chart: (
        <LineChart
          x={[0, 40]} y={[-10, 10]} xLabel="time (µs)" yLabel="volts" lines={[{ points: [[0, 0], [40, 0]], tone: "ghost" }, { points: push }]}
          areas={[{ points: push.map(([x, v]) => [x, Math.max(0, v)]) }, { points: push.map(([x, v]) => [x, Math.min(0, v)]), tone: "bad" }]}
          label="Voltage across the inductor against time: plus 7 volts, then minus 5 volts"
        />
      ),
    },
    right: {
      title: "Current through the inductor",
      chart: (
        <LineChart
          x={[0, 40]} y={[0, 4]} xLabel="time (µs)" yLabel="amps" marks={[{ y: LOAD, label: "average, to the load" }]}
          lines={[{ points: micro(currentPoints({ low: LOAD - swing / 2, peak: LOAD + swing / 2, fall: 1 - FIVE }, FIVE, f, 40e-6)), tone: "second" }]}
          label="Current through the inductor against time"
        />
      ),
    },
    controls: (
      <>
        <Slider label="Switching" value={kHz} min={50} max={400} step={10} shown={`${kHz} kHz`} onChange={setKHz} />
        <Slider label="Inductance" value={uH} min={20} max={100} step={1} shown={`${uH} µH`} onChange={setUH} />
      </>
    ),
    goal: { text: `Get the swing down to 10% of the ${LOAD} A average.`, done: swing <= 0.1 * LOAD },
    why: [
      ["Size of the ripple", "\\Delta i_L = \\frac{(V_{in}-V_o)\\,D}{L f_s}", `(12 − 5) × ${FIVE.toFixed(3)} ÷ (${uH} µH × ${kHz} kHz) = ${swing.toFixed(2)} A`],
      ["Why the current is made of straight lines", "v_L = L\\,\\frac{di}{dt}", "a steady voltage across the inductor gives a steady slope. The capacitor soaks up the swing, so the load sees almost none of it"],
    ],
  };
}

const TOUCH = touchLoad(VIN, FIVE, L_LIGHT, F);
const DRIFT = Array.from({ length: 200 }, (_, i) => { const a = 0.01 * (i + 1); return [a, buckAtLoad(VIN, FIVE, L_LIGHT, F, a).vout]; });

function useLight() {
  const [amps, setAmps] = useState(1.2);
  const now = buckAtLoad(VIN, FIVE, L_LIGHT, F, amps);
  const say = sayLight({ amps, touch: TOUCH, vout: now.vout, normal: 5, rest: now.rest });
  const gaps = now.rest > 0.001 ? [0, 1, 2].map((n) => ({ from: (n + 1 - now.rest) * 10, to: (n + 1) * 10 })) : [];
  return {
    say,
    left: {
      title: "Current through the inductor",
      chart: (
        <LineChart
          x={[0, 30]} y={[0, 3]} xLabel="time (µs)" yLabel="amps" bands={gaps} marks={[{ y: amps, label: "average, to the load" }]}
          lines={[{ points: micro(currentPoints(now, FIVE, F, 30e-6)), tone: "second" }]} label="Current through the inductor against time"
        />
      ),
    },
    right: {
      title: "Output voltage at the same duty",
      chart: (
        <LineChart
          x={[0, 2]} y={[0, 12]} yTicks={[0, 2, 4, 6, 8, 10, 12]} xLabel="load current (A)" yLabel="volts" lines={[{ points: DRIFT }]} marks={[{ x: TOUCH, label: "current touches zero" }]}
          dots={[{ x: amps, y: now.vout, tone: say.tone, label: `${now.vout.toFixed(1)} V` }]} label="Output voltage against load current"
        />
      ),
    },
    controls: <Slider label="Load current" value={amps} min={0.05} max={2} step={0.01} shown={`${amps.toFixed(2)} A`} onChange={setAmps} />,
    goal: { text: "Find the load where the current just touches zero.", done: Math.abs(amps - TOUCH) <= 0.015 },
    why: [
      ["The edge", "I_o = \\tfrac{1}{2}\\Delta i_L", `half of ${(2 * TOUCH).toFixed(2)} A is ${TOUCH.toFixed(2)} A. Above it is continuous conduction, below it discontinuous`],
      ["Output below the edge", "V_o = \\frac{V_{in}}{1 + \\dfrac{2 L f_s I_o}{D^2 V_{in}}}", `${now.vout.toFixed(2)} V now, with 30 µH and 100 kHz. ${amps < TOUCH ? "" : "Above the edge, Vₒ = D Vᵢₙ instead. "}A real converter corrects this by trimming the duty`],
    ],
  };
}

function useUp() {
  const [duty, setDuty] = useState(0.3);
  const [t, setT] = useState(7);
  const vout = boostOut(VIN, duty);
  const closed = isClosed(t / US, duty, F);
  const wave = micro(squarePoints(0, vout, duty, F, 30e-6));
  return {
    say: sayUp({ duty, vin: VIN, vout }),
    left: { title: closed ? "Where the current goes: switch closed" : "Where the current goes: switch open", chart: <BoostCircuit closed={closed} /> },
    right: {
      title: "Voltage across the switch. Drag the dot",
      chart: (
        <LineChart
          x={[0, 30]} y={[0, 60]} xLabel="time (µs)" yLabel="volts" areas={[{ points: wave }]} lines={[{ points: wave }]} marks={[{ y: VIN, label: "average always 12 V" }]}
          dots={[{ x: t, y: closed ? 0 : vout, label: closed ? "closed" : `${vout.toFixed(1)} V`, onMove: (x) => setT(Math.min(29.9, x)) }]} label="Voltage across the switch against time"
        />
      ),
    },
    controls: <Slider label="Time closed" value={duty} min={0} max={0.75} step={0.01} shown={pct(duty)} onChange={setDuty} />,
    goal: { text: "Make 30 V from the 12 V source.", done: Math.abs(vout - 30) < 0.5 },
    why: [
      ["Output of a boost converter", "V_o = \\frac{V_{in}}{1-D}", `12 ÷ (1 − ${duty.toFixed(2)}) = ${vout.toFixed(1)} V`],
      ["Why it must rise", "V_{in}D + (V_{in}-V_o)(1-D) = 0", "the inductor's average voltage is zero, so the average across the switch must equal the source. Power is not created: the source current is larger by the same factor. Losses in real parts limit how far it goes"],
    ],
  };
}

const STEPS = [
  { id: "down", tab: "Step down", q: "How do I get 5 V from 12 V?", intro: "This switch flips open and closed 100,000 times a second. It is never half on, so it wastes very little. The inductor and capacitor smooth the result into a steady output.", use: useDown },
  { id: "ripple", tab: "Ripple", q: "How smooth is what comes out?", intro: "The inductor is pushed forward, then backward, by equal areas. Its current climbs and falls to match. The output stays at 5 V here.", use: useRipple },
  { id: "light", tab: "Light load", q: "What if the load takes very little?", intro: "The swing stays the same size while the average drops. Lower the load current until the bottom of the wave reaches zero, and then go further.", use: useLight },
  { id: "up", tab: "Step up", q: "How can more come out than went in?", intro: "Move the inductor to the source side and let the switch short it out for part of each cycle. When the switch opens, the current has to go somewhere.", use: useUp },
];

const NOTE = "These numbers are worked out in your browser and are unchecked. They assume an ideal switch, diode, inductor and a capacitor large enough to hold the output still.";

/** Switched converters: buck, ripple, light load and boost. */
export default function DcDcConverters({ onDone }) {
  return <Lesson steps={STEPS} note={NOTE} onDone={onDone} />;
}
