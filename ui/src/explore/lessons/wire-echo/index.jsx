import { useMemo, useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { LINE, along, atEnd, build, echo, stairs } from "./maths.js";

const pct = (v) => `${Math.round(Math.abs(v) * 100)}%`;

function useEcho() {
  const [t, setT] = useState(600);
  const [r, setR] = useState(2000);
  const back = echo(r);
  const done = Math.abs(back) < 0.04;
  let say;
  if (done) say = { tone: "good", text: "Nothing comes back. An end resistor of 400 Ω looks to the surge like more of the same wire, so it is simply swallowed." };
  else if (back > 0) say = { tone: t > 1000 ? "bad" : "warn", text: `The end resists more than the wire does, so ${pct(back)} bounces back the same way up. The end itself sees ${atEnd(r).toFixed(1)} times the surge.` };
  else say = { tone: "warn", text: `The end resists less than the wire, so ${pct(back)} bounces back upside down.` };
  return {
    say,
    left: { title: "Voltage along the line, right now", chart: (
      <LineChart label={`The surge after ${t} microseconds`} x={[0, LINE.km]} y={[-1, 2]} xLabel="distance along the line (km)" yLabel="voltage (1 is the surge)" lines={[{ points: sample((x) => along(x, t, r), 0, LINE.km, 300), tone: t > LINE.km / LINE.speed ? "second" : "good" }]} marks={[{ y: 0 }]} />
    ) },
    right: { title: "How much bounces back", chart: (
      <LineChart label={`${pct(back)} comes back with ${r} ohms at the end`} x={[0, 3000]} y={[-1, 1]} xLabel="end resistor (Ω)" yLabel="echo" lines={[{ points: sample((q) => echo(q), 0, 3000) }]} marks={[{ y: 0, label: "no echo" }]} dots={[{ x: r, y: back, tone: done ? "good" : "second" }]} />
    ) },
    controls: (
      <>
        <Slider label="Time" value={t} min={100} max={1900} step={20} shown={`${t} µs`} onChange={setT} />
        <Slider label="End resistor" value={r} min={0} max={3000} step={20} shown={`${r} Ω`} onChange={setR} />
      </>
    ),
    goal: { text: "Choose an end resistor so that nothing bounces back.", done },
    why: [
      ["The echo depends on how the end compares with the wire", "\\rho = \\frac{R - Z_0}{R + Z_0}", `(${r} − 400) ÷ (${r} + 400) = ${back.toFixed(2).replace("-", "−")}`],
      ["Surge impedance is not a resistance you can measure with a meter", "Z_0 = \\sqrt{\\frac{L}{C}}", "it is set by the wire's own inductance and capacitance, near 400 Ω overhead"],
    ],
  };
}

function useCable() {
  const [z, setZ] = useState(800);
  const through = atEnd(z);
  const done = through <= 1 / 3;
  let say;
  if (done) say = { tone: "good", text: `Only ${pct(through)} of the surge gets through. This is why a short cable is often placed between an overhead line and a transformer.` };
  else if (through > 1) say = { tone: "bad", text: `${through.toFixed(1)} times the surge gets through. The voltage rises where the next part resists more.` };
  else say = { tone: "warn", text: `${pct(through)} of the surge still gets through.` };
  return {
    say,
    left: { title: "The surge before and after the join", chart: (
      <LineChart label={`${through.toFixed(2)} times the surge gets through`} x={[0, 300]} y={[-1, 2]} xLabel="distance (km)" yLabel="voltage" bands={[{ from: 150, to: 300, tone: "good" }]} lines={[
        { points: sample((x) => along(x, 250, 400), 0, 150), tone: "ghost" },
        { points: sample((x) => echo(z) * along(300 - x - 75, 500, 400), 0, 150), tone: "second" },
        { points: sample((x) => through * along(x - 75, 500, 400), 150, 300), tone: done ? "good" : through > 1 ? "bad" : "sum" },
      ]} marks={[{ x: 150, label: "the join" }]} />
    ) },
    right: { title: "What gets through", chart: (
      <LineChart label={`${pct(through)} with ${z} ohms`} x={[0, 1000]} y={[0, 2]} xLabel="surge impedance of the next part (Ω)" yLabel="passed on" lines={[{ points: sample((q) => atEnd(q), 0, 1000) }]} marks={[{ y: 1, label: "same as the surge" }, { y: 1 / 3, label: "a third" }]} dots={[{ x: z, y: through, tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Next part" value={z} min={20} max={1000} step={10} shown={`${z} Ω`} onChange={setZ} />,
    goal: { text: "Let no more than a third of the surge through.", done },
    why: [
      ["What passes the join", "\\tau = \\frac{2Z_2}{Z_1 + Z_2}", `2 × ${z} ÷ (400 + ${z}) = ${through.toFixed(2)}`],
      ["An underground cable has much more capacitance", "Z_0 = \\sqrt{\\frac{L}{C}}", "about 40 Ω, a tenth of an overhead line"],
    ],
  };
}

function useRing() {
  const [rs, setRs] = useState(10);
  const pts = useMemo(() => stairs(rs), [rs]);
  const top = Math.max(...pts.map((p) => p[1]));
  const first = build(rs, 1);
  const done = top <= 1.1 && first >= 0.9;
  let say;
  if (done) say = { tone: "good", text: "One step, straight to 1 V. The echo from the far end is swallowed by the resistor when it gets home. Look for these small resistors beside fast chips." };
  else if (top > 1.1) say = { tone: "bad", text: `It shoots up to ${top.toFixed(1)} V, then bounces up and down. A chip at the far end could read one signal as several.` };
  else say = { tone: "warn", text: `No bouncing, but the first step only reaches ${first.toFixed(2)} V. It climbs slowly after that.` };
  return {
    say,
    left: { title: "Voltage at the far end", chart: (
      <LineChart label={`Highest ${top.toFixed(2)} volts, first step ${first.toFixed(2)} volts`} x={[0, 16]} y={[0, 2]} xLabel="time (ns)" yLabel="voltage (V)" lines={[{ points: pts, tone: done ? "good" : top > 1.1 ? "bad" : "second" }]} marks={[{ y: 1, label: "what was sent" }]} />
    ) },
    right: { title: "Height of the first step, for every resistor", chart: (
      <LineChart label={`First step ${first.toFixed(2)} volts at ${rs} ohms`} x={[0, 150]} y={[0, 2]} xLabel="resistor at the start (Ω)" yLabel="first step (V)" bands={[{ from: 41, to: 61, tone: "good", label: "just right" }]} lines={[{ points: sample((q) => build(q, 1), 0, 150) }]} marks={[{ y: 1 }]} dots={[{ x: rs, y: first, tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Resistor" value={rs} min={0} max={150} step={1} shown={`${rs} Ω`} onChange={setRs} />,
    goal: { text: "Reach 1 V in one clean step.", done },
    why: [
      ["The wire and the resistor share the first step, and the open end doubles it", "V_1 = 2\\cdot\\frac{Z_0}{Z_0 + R_s}", `2 × 50 ÷ (50 + ${rs}) = ${first.toFixed(2)} V`],
      ["Each echo is reduced by the resistor at the start", "\\rho_s = \\frac{R_s - Z_0}{R_s + Z_0}", "zero when the resistor matches the track, 50 Ω here"],
    ],
  };
}

const STEPS = [
  { id: "echo", tab: "Echo", q: "What happens at the end of the line?", intro: "Lightning has hit a long line. The surge runs along it at the speed of light. Move the time, and watch it meet the end.", use: useEcho },
  { id: "cable", tab: "Join", q: "Can a wire calm a surge?", intro: "The overhead line now joins something else, shown shaded. Some of the surge passes on and some turns back.", use: useCable },
  { id: "ring", tab: "Small wires", q: "Does it matter on a circuit board?", intro: "The same echoes happen on a 15 cm track, only faster. A chip sends 1 V along it, and the far end is open.", use: useRing },
];

/** Echoes on a wire: reflection, transmission at a join, and matching. */
export default function WireEcho({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
