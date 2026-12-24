import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { farEnd, lost, wireAmps } from "./maths.js";
import { LinePicture } from "./Pictures.jsx";

const LINE = { mw: 100, ohms: 10 };
const X = 0.5;
const pct = (v) => `${Math.round(v * 100)}%`;
const mw = (v) => `${v < 10 ? v.toFixed(1) : Math.round(v)} MW`;

function useVoltage() {
  const [kv, setKv] = useState("66");
  const v = Number(kv);
  const waste = lost(LINE, v);
  const amps = Math.round(wireAmps(LINE.mw, v));
  const done = waste < 3;
  return {
    say: done
      ? { tone: "good", text: `Only ${mw(waste)} lost. The same power needs just ${amps} A, and heat goes with the square of the current.` }
      : { tone: waste > 15 ? "bad" : "warn", text: `The town gets 100 MW, and the wires burn another ${mw(waste)}. It takes ${amps} A to carry the power at ${kv} kV.` },
    left: { title: "One line, 10 Ω in each wire", chart: <LinePicture heat={waste / 25} sent={mw(LINE.mw + waste)} wasted={mw(waste)} amps={`${amps} A`} /> },
    right: { title: "Heat lost at each voltage", chart: (
      <LineChart label={`${mw(waste)} lost at ${kv} kilovolts`} x={[0, 420]} y={[0, 100]} xTicks={[33, 132, 220, 400]} xLabel="line voltage (kV)" yLabel="lost (MW)" lines={[{ points: sample((k) => lost(LINE, k), 30, 420, 400) }]} dots={[{ x: v, y: waste, tone: done ? "good" : "bad" }]} />
    ) },
    controls: <Choice label="Voltage" value={kv} options={["33", "66", "132", "220", "400"].map((k) => [k, `${k} kV`])} onChange={setKv} />,
    goal: { text: "Deliver 100 MW and lose less than 3 MW.", done },
    why: [
      ["More voltage, less current for the same power", "I = \\frac{P}{\\sqrt{3}\\,V}", `100 MW ÷ (√3 × ${kv} kV) = ${amps} A`],
      ["Heat depends on current squared", "P_{loss} = 3 I^2 R = \\frac{P^2 R}{V^2}", "twice the voltage, a quarter of the loss. Transformers make this possible, which is why grids use AC"],
    ],
  };
}

function useLimit() {
  const [n, setN] = useState(25);
  const of = (k) => farEnd({ x: X, g: k / 50 });
  const now = of(n);
  const done = now.power > 0.995;
  let say;
  if (done) say = { tone: "good", text: `This is all the line can give, and the voltage is already down to ${pct(now.volts)}. One more heater, and everyone gets less.` };
  else if (n > 100) say = { tone: "bad", text: `Too many. Each new heater drags the voltage down so far that the total heat falls to ${pct(now.power)} of the best.` };
  else say = { tone: "warn", text: `${n} heaters on. The voltage has sagged to ${pct(now.volts)}, but the town still gets more heat with each one.` };
  return {
    say,
    left: { title: "Voltage at the end of the line", chart: (
      <LineChart label={`Voltage ${pct(now.volts)}`} x={[0, 300]} y={[0, 120]} xLabel="heaters switched on" yLabel="voltage (%)" lines={[{ points: sample((k) => of(k).volts * 100, 0, 300), tone: n > 100 ? "second" : "good" }]} dots={[{ x: n, y: now.volts * 100, tone: n > 105 ? "bad" : "good" }]} />
    ) },
    right: { title: "Heat the whole town gets", chart: (
      <LineChart label={`${pct(now.power)} of the most the line can deliver`} x={[0, 300]} y={[0, 120]} xLabel="heaters switched on" yLabel="power (% of the most possible)" lines={[{ points: sample((k) => of(k).power * 100, 0, 300), tone: n > 100 ? "second" : "good" }]} dots={[{ x: n, y: now.power * 100, tone: n > 105 ? "bad" : "good" }]} />
    ) },
    controls: <Slider label="Heaters" value={n} min={0} max={300} step={1} shown={String(n)} onChange={setN} />,
    goal: { text: "Find how many heaters give the town the most heat.", done },
    why: [
      ["The line's reactance takes a share of the voltage", "V = \\frac{E}{\\sqrt{1 + (XG)^2}}", `now ${now.volts.toFixed(2)} of the sending voltage`],
      ["So there is a most it can deliver", "P_{max} = \\frac{E^2}{2X}", "past this point real grids suffer voltage collapse, because motors and chargers pull even harder"],
    ],
  };
}

function useSupport() {
  const [b, setB] = useState(0);
  const [time, setTime] = useState("evening");
  const g = time === "evening" ? 1.6 : 0.1;
  const v = farEnd({ x: X, g, b }).volts;
  const ok = Math.abs(v - 1) <= 0.05;
  const done = time === "evening" && ok;
  let say;
  if (v > 1.05) say = { tone: "bad", text: `${pct(v)} of the right voltage. ${time === "night" ? "Few loads are on at night, so the capacitor pushes it far too high. It has to be switched off." : "Too much capacitor. Bulbs and motors would burn out."}` };
  else if (done) say = { tone: "good", text: "Back to normal, with the same line and the same load. Now look at what this capacitor does at night." };
  else if (ok) say = { tone: "good", text: "Fine at night. A lightly loaded line hardly sags, so it needs no help." };
  else say = { tone: "warn", text: `Everyone is cooking, and the voltage is only ${pct(v)}. Lights are dim.` };
  return {
    say,
    left: { title: "Voltage at the town", chart: (
      <LineChart label={`Voltage ${pct(v)}`} x={[0, 1.2]} y={[60, 180]} xTicks={[0, 0.4, 0.8, 1.2]} yTicks={[60, 80, 100, 120, 140, 160, 180]} xLabel="capacitor size" yLabel="voltage (%)" lines={[{ points: sample((c) => farEnd({ x: X, g: time === "evening" ? 0.1 : 1.6, b: c }).volts * 100, 0, 1.2), tone: "ghost" }, { points: sample((c) => farEnd({ x: X, g, b: c }).volts * 100, 0, 1.2) }]} marks={[{ y: 100, label: "right voltage" }]} dots={[{ x: b, y: v * 100, tone: ok ? "good" : "bad" }]} />
    ) },
    right: { title: "Voltage as more of the town switches on", chart: (
      <LineChart label="Voltage against load, with and without the capacitor" x={[0, 2]} y={[60, 180]} xTicks={[0, 0.5, 1, 1.5, 2]} yTicks={[60, 80, 100, 120, 140, 160, 180]} xLabel="load" yLabel="voltage (%)" lines={[{ points: sample((l) => farEnd({ x: X, g: l }).volts * 100, 0, 2), tone: "ghost" }, { points: sample((l) => farEnd({ x: X, g: l, b }).volts * 100, 0, 2) }]} marks={[{ y: 100 }]} dots={[{ x: g, y: v * 100, tone: ok ? "good" : "bad", label: time }]} />
    ) },
    controls: (
      <>
        <Slider label="Capacitor" value={b} min={0} max={1.2} step={0.02} shown={b.toFixed(2)} onChange={setB} />
        <Choice label="Time" value={time} options={[["evening", "Evening, heavy load"], ["night", "Night, light load"]]} onChange={setTime} />
      </>
    ),
    goal: { text: "In the evening, bring the voltage within 5% of normal.", done },
    why: [
      ["A capacitor cancels part of the line's pull", "V = \\frac{E}{\\sqrt{(1 - XB)^2 + (XG)^2}}", `1 − 0.5 × ${b.toFixed(2)} = ${(1 - X * b).toFixed(2)}`],
      ["With little load it lifts the voltage above the source", "V \\approx \\frac{E}{1 - XB} > E", "a long line has capacitance of its own, and does this by itself. That is the Ferranti effect"],
    ],
  };
}

const STEPS = [
  { id: "voltage", tab: "High voltage", q: "Why are the towers so tall?", intro: "A town needs 100 MW from a distant power station. Choose the voltage to send it at.", use: useVoltage },
  { id: "limit", tab: "The limit", q: "Can a line run out?", intro: "Even without losses, a line has a limit. Switch on heaters one by one and watch the whole town.", use: useLimit },
  { id: "support", tab: "Support", q: "How do you hold the voltage up?", intro: "Building another line takes years. A capacitor at the far end takes a day.", use: useSupport },
];

/** Power down a long line: transmission voltage, the power limit, and capacitor support. */
export default function LongLine({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
