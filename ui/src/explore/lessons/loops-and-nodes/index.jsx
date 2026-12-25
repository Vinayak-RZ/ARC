import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { ANSWER, LED, SUPPLY, bulbs, into, ledCurrent, surplus } from "./maths.js";
import { Node } from "./Node.jsx";

function useLoop() {
  const [r, setR] = useState(150);
  const ma = ledCurrent(r);
  const done = ma >= 10 && ma <= 20;
  const over = LED.battery - LED.led;
  let say;
  if (done) say = { tone: "good", text: `${ma.toFixed(0)} mA, a healthy glow. The LED keeps its 2 V, so the resistor always gets the other ${over} V. You only chose the current.` };
  else if (ma > 20) say = { tone: "bad", text: `${ma.toFixed(0)} mA. The LED will burn out.` };
  else say = { tone: "warn", text: `${ma.toFixed(0)} mA. Safe, but you can hardly see it.` };
  return {
    say,
    left: { title: "Voltage as height, once around the loop", chart: (
      <LineChart label={`Up 9 volts at the battery, down ${over} at the resistor, down 2 at the LED`} x={[0, 4]} y={[0, 10]} xTicks={[0.5, 1.5, 2.5, 3.5]} fmtX={(v) => ({ 0.5: "battery", 1.5: "resistor", 2.5: "LED", 3.5: "back home" })[v]} xLabel="" yLabel="height (V)" lines={[{ points: [[0, 0], [0.5, 0], [0.5, 9]], tone: "good" }, { points: [[0.5, 9], [1.2, 9], [1.8, 2]], tone: "second" }, { points: [[1.8, 2], [2.2, 2], [2.8, 0]], tone: "bad" }, { points: [[2.8, 0], [4, 0]], tone: "sum" }]} />
    ) },
    right: { title: "Current, for every resistor", chart: (
      <LineChart label={`${ma.toFixed(0)} milliamps with ${r} ohms`} x={[100, 1000]} y={[0, 70]} xTicks={[200, 400, 600, 800, 1000]} xLabel="resistor (Ω)" yLabel="current (mA)" lines={[{ points: sample(ledCurrent, 100, 1000) }]} marks={[{ y: 20, label: "most the LED can take" }, { y: 10 }]} dots={[{ x: r, y: ma, tone: done ? "good" : ma > 20 ? "bad" : "second" }]} />
    ) },
    controls: <Slider label="Resistor" value={r} min={100} max={1000} step={10} shown={`${r} Ω`} onChange={setR} />,
    goal: { text: "Give the LED between 10 and 20 mA.", done },
    why: [
      ["Go once around, and you are back at the same height", "9 - V_R - 2 = 0", "Kirchhoff's voltage law"],
      ["So the resistor's share is known before you choose it", "I = \\frac{9 - 2}{R}", `7 V ÷ ${r} Ω = ${ma.toFixed(1)} mA`],
    ],
  };
}

function useSplit() {
  const [n, setN] = useState(1);
  const b = bulbs(n);
  const blown = b.total > 10;
  let say;
  if (blown) say = { tone: "good", text: `Pop. ${n} bulbs together ask for ${b.total.toFixed(1)} A, and the 10 A fuse has gone. No single bulb did anything wrong.` };
  else say = { tone: "warn", text: `Each bulb takes ${b.each.toFixed(1)} A, and the battery must supply all of it: ${b.total.toFixed(1)} A.` };
  return {
    say,
    left: { title: "Current from the battery", chart: (
      <LineChart label={`${b.total.toFixed(1)} amps for ${n} bulbs`} x={[0, 10]} y={[0, 20]} xTicks={[0, 2, 4, 6, 8, 10]} xLabel="bulbs switched on" yLabel="current (A)" lines={[{ points: Array.from({ length: 11 }, (_, i) => [i, bulbs(i).total]) }]} marks={[{ y: 10, label: "fuse" }]} dots={[{ x: n, y: b.total, tone: blown ? "bad" : "second" }]} />
    ) },
    right: { title: "Voltage left for the bulbs", chart: (
      <LineChart label={`${b.volts.toFixed(1)} volts`} x={[0, 10]} y={[0, 14]} xTicks={[0, 2, 4, 6, 8, 10]} xLabel="bulbs switched on" yLabel="voltage (V)" lines={[{ points: Array.from({ length: 11 }, (_, i) => [i, bulbs(i).volts]) }]} dots={[{ x: n, y: b.volts, tone: "second" }]} />
    ) },
    controls: <Slider label="Bulbs on" value={n} min={0} max={10} step={1} shown={String(n)} onChange={setN} />,
    goal: { text: "Find out how many bulbs blow the 10 A fuse.", done: blown },
    why: [
      ["What flows into a join must flow out", "I = I_1 + I_2 + \\dots", `${n} × ${b.each.toFixed(2)} A = ${b.total.toFixed(1)} A. Kirchhoff's current law`],
      ["And the battery's own resistance takes a share of the voltage", "V = 12 - 0.1\\,I", `12 − 0.1 × ${b.total.toFixed(1)} = ${b.volts.toFixed(1)} V, so all the bulbs dim a little`],
    ],
  };
}

function useNode() {
  const [v, setV] = useState(8);
  const left = surplus(v);
  const done = Math.abs(left) < 0.05;
  const flow = into(v);
  let say;
  if (done) say = { tone: "good", text: `At ${v.toFixed(2)} V, what comes in goes out. You have just solved a circuit by the node method. A simulator does the same, for thousands of points at once.` };
  else if (left < 0) say = { tone: "warn", text: `Too high. ${Math.abs(left).toFixed(1)} mA more flows out than in, and charge cannot appear from nowhere.` };
  else say = { tone: "warn", text: `Too low. ${left.toFixed(1)} mA more flows in than out, and it would pile up.` };
  return {
    say,
    left: { title: "Guess the voltage of the point in the middle", chart: <Node v={v} balanced={done} /> },
    right: { title: "What is left over, for every guess", chart: (
      <LineChart label={`${left.toFixed(2)} milliamps left over at ${v.toFixed(2)} volts`} x={[0, 10]} y={[-10, 10]} xLabel="guess (V)" yLabel="in, minus out (mA)" lines={[{ points: [[0, surplus(0)], [10, surplus(10)]] }]} marks={[{ y: 0, label: "balanced" }]} dots={[{ x: v, y: left, tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Guess" value={v} min={0} max={10} step={0.05} shown={`${v.toFixed(2)} V`} onChange={setV} />,
    goal: { text: "Find the voltage at which nothing is left over.", done },
    why: [
      ["Write each current with the one unknown", "\\frac{10 - V}{2} + \\frac{4 - V}{1} + \\frac{0 - V}{4} = 0", `${flow.map((f) => f.toFixed(1).replace("-", "−")).join(" + ")} = ${left.toFixed(1).replace("-", "−")} mA`],
      ["It is a straight line, so one step of algebra finds the zero", "V = \\frac{10/2 + 4/1}{1/2 + 1/1 + 1/4}", `9 ÷ 1.75 = ${ANSWER.toFixed(2)} V`],
    ],
  };
}

const STEPS = [
  { id: "loop", tab: "Round", q: "Where does the voltage go?", intro: "Think of voltage as height. The battery lifts, and each part lets you down again. An LED always takes 2 V.", use: useLoop },
  { id: "split", tab: "Join", q: "Where does the current go?", intro: `Bulbs hang side by side on a ${SUPPLY.volts} V battery, behind a 10 A fuse. Switch more of them on.`, use: useSplit },
  { id: "node", tab: "Solve", q: "How do you solve a whole circuit?", intro: "Only one voltage is unknown here. Guess it, and see whether the currents agree with you.", use: useNode },
];

/** What goes round, what comes in: Kirchhoff's two laws and the node method. */
export default function LoopsAndNodes({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
