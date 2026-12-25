import { useMemo, useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { MOTOR, start, steady } from "./maths.js";
import { Push } from "./Push.jsx";

function useLoad() {
  const [t, setT] = useState(5);
  const s = steady(t);
  const done = s.amps >= 44 && s.amps <= 52;
  let say;
  if (s.amps > 52) say = { tone: "bad", text: `${Math.round(s.amps)} A is more than this motor can carry for long. It would overheat.` };
  else if (done) say = { tone: "good", text: `${Math.round(s.amps)} A, its full load, and it slowed by only ${Math.round(100 * (1 - s.rpm / steady(0).rpm))}%. Slowing a little is how it asks for more current.` };
  else say = { tone: "warn", text: `Turning freely, it pushes back with ${Math.round(s.back)} of the 220 V. Hardly anything is left to drive a current.` };
  return {
    say,
    left: { title: "Where the 220 V goes", chart: <Push volts={MOTOR.volts} back={s.back} amps={s.amps} rpm={s.rpm} /> },
    right: { title: "Speed under load", chart: (
      <LineChart label={`${Math.round(s.rpm)} rpm at ${t} newton metres`} x={[0, 90]} y={[0, 1800]} xLabel="load (N·m)" yLabel="speed (rpm)" lines={[{ points: sample((q) => steady(q).rpm, 0, 90) }]} dots={[{ x: t, y: s.rpm, tone: done ? "good" : s.amps > 52 ? "bad" : "second" }]} />
    ) },
    controls: <Slider label="Load" value={t} min={0} max={90} step={1} shown={`${t} N·m`} onChange={setT} />,
    goal: { text: "Load the motor until it draws its full 50 A or so.", done },
    why: [
      ["A turning coil makes its own voltage", "E = k\\phi\\omega", `${Math.round(s.back)} V at this speed`],
      ["Only the difference drives current", "I = \\frac{V - E}{R_a}", `${(MOTOR.volts - s.back).toFixed(1)} V ÷ ${MOTOR.ra} Ω = ${s.amps.toFixed(1)} A`],
    ],
  };
}

function useStart() {
  const [r, setR] = useState(0);
  const pts = useMemo(() => start(r), [r]);
  const plain = useMemo(() => start(0), []);
  const peak = pts[0][2];
  const at = pts.find((p) => p[1] >= 1000)?.[0];
  const safe = peak <= 150;
  const quick = at !== undefined && at <= 1.2;
  const done = safe && quick;
  let say;
  if (done) say = { tone: "good", text: `${Math.round(peak)} A at most, and up to speed in ${at.toFixed(1)} s. Once it turns, it protects itself, so the resistor is then taken out.` };
  else if (!safe) say = { tone: "bad", text: `${Math.round(peak)} A at the first moment, about ${Math.round(peak / MOTOR.rated)} times normal. Standing still, it pushes back with nothing at all.` };
  else say = { tone: "warn", text: "Gentle, but too gentle. It takes too long to get up to speed." };
  return {
    say,
    left: { title: "Current while starting", chart: (
      <LineChart label={`Peaks at ${Math.round(peak)} amps`} x={[0, 3]} y={[0, 600]} xLabel="time (s)" yLabel="current (A)" lines={[...(r ? [{ points: plain.map((p) => [p[0], p[2]]), tone: "ghost" }] : []), { points: pts.map((p) => [p[0], p[2]]), tone: safe ? "good" : "bad" }]} marks={[{ y: 150, label: "safe for the brushes" }]} />
    ) },
    right: { title: "Speed while starting", chart: (
      <LineChart label={at === undefined ? "Does not reach 1000 rpm in 3 seconds" : `Reaches 1000 rpm in ${at.toFixed(1)} seconds`} x={[0, 3]} y={[0, 1800]} xLabel="time (s)" yLabel="speed (rpm)" lines={[...(r ? [{ points: plain.map((p) => [p[0], p[1]]), tone: "ghost" }] : []), { points: pts.map((p) => [p[0], p[1]]), tone: quick ? "good" : "second" }]} marks={[{ y: 1000, label: "reach this within 1.2 s" }]} />
    ) },
    controls: <Slider label="Added resistor" value={r} min={0} max={6} step={0.1} shown={`${r.toFixed(1)} Ω`} onChange={setR} />,
    goal: { text: "Stay under 150 A, and reach 1000 rpm within 1.2 seconds.", done },
    why: [
      ["At rest there is nothing pushing back", "I_{start} = \\frac{V}{R_a + R}", `${MOTOR.volts} ÷ ${(MOTOR.ra + r).toFixed(1)} = ${Math.round(peak)} A`],
      ["As it speeds up, its own voltage takes over", "J\\frac{d\\omega}{dt} = k\\phi I - T_{load}", "large motors take the resistor out in steps, or use electronics"],
    ],
  };
}

function useField() {
  const [f, setF] = useState(100);
  const s = steady(20, { field: f / 100 });
  const fast = s.rpm >= 2000;
  const wild = s.rpm > 2600;
  const done = fast && !wild;
  let say;
  if (wild) say = { tone: "bad", text: s.rpm > 5000 ? `${Math.round(s.rpm).toLocaleString("en-IN")} rpm. The motor would tear itself apart. This is why the field wire must never come loose.` : `${Math.round(s.rpm).toLocaleString("en-IN")} rpm is faster than this rotor is built for.` };
  else if (done) say = { tone: "good", text: `${Math.round(s.rpm)} rpm from the same 220 V. The price is current: ${Math.round(s.amps)} A instead of 15 A for the same load.` };
  else say = { tone: "warn", text: `${Math.round(s.rpm)} rpm. The magnets are strong, so it pushes back enough without turning any faster.` };
  return {
    say,
    left: { title: "Speed, with the same load of 20 N·m", chart: (
      <LineChart label={`${Math.round(s.rpm)} rpm`} x={[10, 100]} y={[0, 7000]} xLabel="strength of the magnets (%)" yLabel="speed (rpm)" lines={[{ points: sample((q) => steady(20, { field: q / 100 }).rpm, 10, 100, 300) }]} marks={[{ y: 2600, label: "fastest it is built for" }]} dots={[{ x: f, y: Math.min(6900, s.rpm), tone: wild ? "bad" : done ? "good" : "second" }]} />
    ) },
    right: { title: "Current it needs", chart: (
      <LineChart label={`${Math.round(s.amps)} amps`} x={[10, 100]} y={[0, 160]} xLabel="strength of the magnets (%)" yLabel="current (A)" lines={[{ points: sample((q) => steady(20, { field: q / 100 }).amps, 10, 100, 300) }]} marks={[{ y: MOTOR.rated, label: "full load" }]} dots={[{ x: f, y: s.amps, tone: s.amps > MOTOR.rated ? "bad" : done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Magnets" value={f} min={10} max={100} step={1} shown={`${f}%`} onChange={setF} />,
    goal: { text: "Run at 2000 rpm or more, without passing 2600.", done },
    why: [
      ["Weaker magnets, so it must turn faster to push back", "\\omega = \\frac{V - IR_a}{k\\phi}", "speed goes up as the field goes down"],
      ["And each amp turns it less strongly", "T = k\\phi I", `20 ÷ (${MOTOR.k} × ${(f / 100).toFixed(2)}) = ${s.amps.toFixed(1)} A`],
    ],
  };
}

const STEPS = [
  { id: "load", tab: "Load", q: "How does it know to work harder?", intro: "A turning motor is also a generator. It makes a voltage of its own, against the supply. Give it something to turn.", use: useLoad },
  { id: "start", tab: "Starting", q: "Why not just switch it on?", intro: "At the first moment the motor is not turning yet. Add a resistor in its path and choose how large.", use: useStart },
  { id: "field", tab: "Faster", q: "How do you make it go faster?", intro: "The supply is already at its limit. You can only make the motor's magnets weaker.", use: useField },
];

/** The motor that pushes back: back EMF, starting current, and field weakening. */
export default function DcMotor({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
