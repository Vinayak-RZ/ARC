import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { Arrows } from "../spinning-arrows/Arrows.jsx";
import { arrow } from "../spinning-arrows/maths.js";
import { Band } from "./Band.jsx";
import { X, angleFor, bestField, feed, limit, meet, power } from "./maths.js";

const wave = (e, deg) => sample((t) => e * Math.sin(2 * Math.PI * t + (deg * Math.PI) / 180), 0, 2, 240);

function useJoin() {
  const [e, setE] = useState(0.7);
  const [deg, setDeg] = useState(60);
  const { gap, amps } = meet(e, deg);
  const done = amps <= 0.1;
  let say;
  if (done) say = { tone: "good", text: "Same height, same moment. Close the switch now and almost nothing happens, which is exactly what you want." };
  else if (amps > 1) say = { tone: "bad", text: `Closing now would send ${amps.toFixed(1)} times full current through the machine, and wrench the shaft.` };
  else say = { tone: "warn", text: `Better. Closing now would still give a jolt of ${amps.toFixed(1)} times full current.` };
  return {
    say,
    left: { title: "The grid in grey, your machine in blue", chart: (
      <LineChart label={`Your machine at ${Math.round(e * 100)} percent voltage, ${deg} degrees ahead`} x={[0, 2]} y={[-1.5, 1.5]} xTicks={[0, 0.5, 1, 1.5, 2]} yTicks={[-1, 0, 1]} xLabel="turns" yLabel="voltage" lines={[{ points: wave(1, 0), tone: "ghost" }, { points: wave(e, deg) }]} />
    ) },
    right: { title: "The gap between them drives the current", chart: (
      <Arrows reach={1.5} x0={180} label={`The gap is ${(amps * X).toFixed(2)}`} arrows={[{ to: [1, 0], tone: "sum", label: "grid", flip: true }, { to: arrow(e, deg), tone: "good", label: "machine" }, ...(amps > 0.05 ? [{ at: [1, 0], to: gap, tone: "second", label: amps > 0.3 ? "gap" : "" , flip: true }] : [])]} />
    ) },
    controls: (
      <>
        <Slider label="Voltage" value={e} min={0.5} max={1.5} step={0.02} shown={`${Math.round(e * 100)}%`} onChange={setE} />
        <Slider label="Ahead by" value={deg} min={-90} max={90} step={2} shown={`${String(deg).replace("-", "−")}°`} onChange={setDeg} />
      </>
    ),
    goal: { text: "Line the machine up until it is safe to close the switch.", done },
    why: [
      ["Only the difference drives a current", "I = \\frac{E - V}{jX_s}", `${(amps * X).toFixed(2)} ÷ ${X} = ${amps.toFixed(2)} of full current`],
      ["Four things must match", "V,\\ f,\\ \\text{phase, phase order}", "if the speeds differ, the angle keeps drifting, so you wait for it to pass zero"],
    ],
  };
}

const FIELD = 1.2;
function useLoad() {
  const [p, setP] = useState(0.4);
  const deg = angleFor(p, FIELD);
  const held = deg !== null;
  const top = limit(FIELD);
  let say;
  if (!held) say = { tone: "good", text: `Snap. Beyond ${top.toFixed(1)} times its rating the band cannot pull any harder, and the machine slips out of step. Breakers must cut it off at once.` };
  else if (deg > 45) say = { tone: "warn", text: `${Math.round(deg)}° ahead. The band is stretched far, and there is little left to catch a sudden push.` };
  else say = { tone: "warn", text: `The turbine pushes the rotor ${Math.round(deg)}° ahead of the grid. It still turns at exactly the same speed. Only the angle changed.` };
  return {
    say,
    left: { title: "Seen while turning along with the grid", chart: <Band deg={held ? deg : 150} held={held} /> },
    right: { title: "Power the band can carry", chart: (
      <LineChart label={held ? `${p.toFixed(2)} at ${Math.round(deg)} degrees` : "More than it can carry"} x={[0, 180]} y={[0, 2]} xTicks={[0, 45, 90, 135, 180]} xLabel="angle (°)" yLabel="power (× rating)" bands={[{ from: 90, to: 180, tone: "bad", label: "slips" }]} lines={[{ points: sample((d) => power(d, FIELD), 0, 180) }]} marks={[{ y: p, label: held ? "" : "what the turbine sends" }]} dots={held ? [{ x: deg, y: p, tone: deg > 45 ? "second" : "good" }] : []} />
    ) },
    controls: <Slider label="Turbine power" value={p} min={0} max={1.8} step={0.05} shown={`× ${p.toFixed(2)}`} onChange={setP} />,
    goal: { text: "Find out how much it takes to pull the machine out of step.", done: !held },
    why: [
      ["Power grows with the sine of the angle", "P = \\frac{EV}{X_s}\\sin\\delta", `most at 90°: ${FIELD} × 1 ÷ ${X} = ${top.toFixed(2)}`],
      ["Its speed never changes, only the grid sets it", "N_s = \\frac{120f}{P}", "for a 4-pole machine at 50 Hz, 1500 rpm"],
    ],
  };
}

const LOAD = 0.8;
function useField() {
  const [e, setE] = useState(1.8);
  const now = feed(LOAD, e);
  const best = bestField(LOAD);
  const done = now !== null && now.amps <= LOAD * 1.02;
  let say;
  if (!now) say = { tone: "bad", text: "The magnet is too weak to hold this much power. The machine slips." };
  else if (done) say = { tone: "good", text: "The least current for this power. All of it does useful work." };
  else if (e > best) say = { tone: "warn", text: `The strong magnet pushes out ${Math.round(now.amps * 100)}% current. The extra part feeds other people's motors, and holds the voltage up.` };
  else say = { tone: "warn", text: `The weak magnet borrows from the grid, so the current rises to ${Math.round(now.amps * 100)}%.` };
  return {
    say,
    left: { title: "The arrows behind it", chart: now ? (
      <Arrows reach={1.6} x0={90} label={`Machine ${e.toFixed(2)} at ${Math.round(now.deg)} degrees, current ${now.amps.toFixed(2)}`} arrows={[{ to: arrow(e, now.deg), tone: "good", label: "magnet" }, { to: [1, 0], tone: "sum", label: "grid", flip: true }, { to: [LOAD, -now.q], tone: "second", label: Math.abs(now.q) > 0.25 ? "current" : "", flip: now.q > 0 }]} />
    ) : <Band deg={150} held={false} /> },
    right: { title: "Current, for every magnet strength", chart: (
      <LineChart label={now ? `${Math.round(now.amps * 100)} percent current` : "Slipped"} x={[0.5, 2.2]} y={[0, 2]} xTicks={[0.5, 1, 1.5, 2]} xLabel="magnet strength" yLabel="current (× full)" bands={[{ from: 0.5, to: LOAD * X, tone: "bad", label: "slips" }]} lines={[{ points: sample((q) => feed(LOAD, q)?.amps ?? NaN, LOAD * X + 1e-6, 2.2, 300) }]} dots={now ? [{ x: e, y: now.amps, tone: done ? "good" : "second" }] : []} />
    ) },
    controls: <Slider label="Magnet" value={e} min={0.5} max={2.2} step={0.02} shown={e.toFixed(2)} onChange={setE} />,
    goal: { text: "Deliver the same power with the least current.", done },
    why: [
      ["The field sets the reactive power, not the real power", "Q = \\frac{V(E\\cos\\delta - V)}{X_s}", now ? `${now.q.toFixed(2).replace("-", "−")} of rating here` : "no steady value once it slips"],
      ["The curve is the V curve, and its lowest point is power factor 1", "I = \\frac{\\sqrt{P^2 + Q^2}}{V}", now ? `power factor ${now.pf.toFixed(2)}` : ""],
    ],
  };
}

const STEPS = [
  { id: "join", tab: "Join", q: "When is it safe to join the grid?", intro: "A generator is spinning, not yet connected. Before you close the switch, its voltage must match the grid's.", use: useJoin },
  { id: "load", tab: "Load", q: "What holds it in step?", intro: "Once joined, the rotor's magnet is tied to the grid's as if by a rubber band. Now let the turbine push.", use: useLoad },
  { id: "field", tab: "Magnet", q: "What does a stronger magnet do?", intro: "The turbine now sends a steady 80% power. You control only the current in the rotor's magnet.", use: useField },
];

/** Two magnets and a rubber band: synchronising, the power angle and V curves. */
export default function RubberBand({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
