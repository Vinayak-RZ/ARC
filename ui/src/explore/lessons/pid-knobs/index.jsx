import { useMemo, useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { judge, kiLimit, run } from "./maths.js";

const pct = (x) => `${Math.round(Math.abs(x) * 100)}%`;
const target = [{ y: 1, label: "target" }];

function TempChart({ temp, before, tone, y = [0, 1.8], label }) {
  return <LineChart label={label} x={[0, 12]} y={y} xLabel="time (min)" yLabel="temperature (1 = target)" lines={[...(before ? [{ points: before, tone: "ghost" }] : []), { points: temp, tone }]} marks={target} />;
}

function useP() {
  const [kp, setKp] = useState(2);
  const { temp } = useMemo(() => run({ kp }), [kp]);
  const { over, left } = judge(temp);
  const done = left < 0.1;
  let say;
  if (done) say = { tone: "warn", text: `Only ${pct(left)} short now, but it first shoots ${pct(over)} past. More push brings the end closer and the start wilder.` };
  else say = { tone: "warn", text: `It stops ${pct(left)} short. At the target the error would be zero, so the heat would be zero, and the oven would cool.` };
  return {
    say,
    left: { title: "The oven's temperature", chart: <TempChart temp={temp} tone={done ? "good" : "second"} label={`Ends ${pct(left)} short, overshoots ${pct(over)}`} /> },
    right: { title: "What is left over, for every setting", chart: (
      <LineChart label={`${pct(left)} left over`} x={[0, 20]} y={[0, 100]} xLabel="P" yLabel="left over (%)" lines={[{ points: sample((k) => 100 / (1 + k), 0, 20) }]} dots={[{ x: kp, y: 100 / (1 + kp), tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="P" value={kp} min={0.5} max={20} step={0.5} shown={kp.toFixed(1)} onChange={setKp} />,
    goal: { text: "Bring what is left over below 10%.", done },
    why: [
      ["Push in proportion to the error", "u = K_p\\,e", "no error, no push"],
      ["So a steady oven needs a steady error", "e_{ss} = \\frac{1}{1 + K_p}", `1 ÷ ${(1 + kp).toFixed(1)} = ${pct(1 / (1 + kp))}. It never reaches zero`],
    ],
  };
}

function useI() {
  const [ki, setKi] = useState(0);
  const { temp, heat } = useMemo(() => run({ kp: 3, ki }), [ki]);
  const before = useMemo(() => run({ kp: 3 }).temp, []);
  const { over, left } = judge(temp);
  const wild = ki >= kiLimit(3);
  const done = !wild && Math.abs(left) < 0.01 && over < 0.1;
  let say;
  if (wild) say = { tone: "bad", text: "The swings grow instead of dying. It keeps adding up old errors long after they are gone." };
  else if (done) say = { tone: "good", text: `Exactly on target, and it barely overshoots (${pct(over)}). The controller remembers past errors, so it can push even when the error is zero.` };
  else if (ki === 0) say = { tone: "warn", text: "With P alone it stays 25% short, for ever." };
  else if (over >= 0.1) say = { tone: "warn", text: `It gets there, but shoots ${pct(over)} past first. It had saved up too much push.` };
  else say = { tone: "warn", text: `It is creeping up, with ${(left * 100).toFixed(1)}% still to go after 12 minutes.` };
  return {
    say,
    left: { title: "The oven's temperature, with P = 3", chart: <TempChart temp={temp} before={before} tone={wild ? "bad" : done ? "good" : "second"} label={`Ends ${pct(left)} off, overshoots ${pct(over)}`} /> },
    right: { title: "The heat it asks for", chart: (
      <LineChart label="Heat over time" x={[0, 12]} y={[-2, 6]} xLabel="time (min)" yLabel="heat" lines={[{ points: heat, tone: wild ? "bad" : done ? "good" : "second" }]} marks={[{ y: 1, label: "needed to stay at target" }]} />
    ) },
    controls: <Slider label="I" value={ki} min={0} max={12} step={0.1} shown={ki.toFixed(1)} onChange={setKi} />,
    goal: { text: "End exactly on target, without going more than 10% past it.", done },
    why: [
      ["Add up the error over time, and push with that too", "u = K_p\\,e + K_i \\int e\\,dt", "the sum stops growing only when the error is zero"],
      ["Too much and it never settles", "K_i < 2.5\\,(1 + K_p)", `${kiLimit(3)} is the limit here, from the Routh test`],
    ],
  };
}

function useD() {
  const [kd, setKd] = useState(0);
  const { temp, heat, jitter } = useMemo(() => run({ kp: 12, ki: 6, kd, shake: 0.01 }, 12, 1200), [kd]);
  const before = useMemo(() => run({ kp: 12, ki: 6, shake: 0.01 }).temp, []);
  const { over } = judge(temp);
  const calm = over < 0.2;
  const quiet = jitter < 0.9;
  const done = calm && quiet;
  let say;
  if (done) say = { tone: "good", text: `It overshoots ${pct(over)} instead of 39%, and the heater can live with this. D sees the temperature rising fast and eases off early.` };
  else if (calm) say = { tone: "warn", text: "Calm temperature, but look at the heater. D reacts to every tiny flicker in the reading." };
  else say = { tone: "warn", text: `Fast, but it shoots ${pct(over)} past. P and I only see where it is, not how fast it is coming.` };
  return {
    say,
    left: { title: "The oven's temperature, with P = 12 and I = 6", chart: <TempChart temp={temp} before={before} tone={done ? "good" : "second"} label={`Overshoots ${pct(over)}`} /> },
    right: { title: "The heat it asks for, with a slightly noisy sensor", chart: (
      <LineChart label={`Heater jitter ${jitter.toFixed(1)}`} x={[0, 12]} y={[-6, 14]} yTicks={[-5, 0, 5, 10]} xLabel="time (min)" yLabel="heat" lines={[{ points: heat, tone: quiet ? "good" : "bad" }]} />
    ) },
    controls: <Slider label="D" value={kd} min={0} max={8} step={0.1} shown={kd.toFixed(1)} onChange={setKd} />,
    goal: { text: "Get the overshoot under 20% without shaking the heater to pieces.", done },
    why: [
      ["Push back against speed", "u = K_p\\,e + K_i \\int e\\,dt + K_d \\frac{de}{dt}", "like a shock absorber"],
      ["Fast flicker has a steep slope, so D makes it bigger", "\\frac{d}{dt} \\sin \\omega t = \\omega \\cos \\omega t", "real controllers filter D, and many loops leave it out"],
    ],
  };
}

const STEPS = [
  { id: "p", tab: "P", q: "Why does it stop short?", intro: "An oven should reach its target. The controller looks at how far off it is, and heats in proportion.", use: useP },
  { id: "i", tab: "I", q: "How do you remove the last bit?", intro: "Give the controller a memory. The longer it has been too cold, the harder it pushes.", use: useI },
  { id: "d", tab: "D", q: "How do you stop the overshoot?", intro: "This one is tuned to be fast. Let it also look at how quickly the temperature is changing.", use: useD },
];

/** The three PID knobs: what P, I and D each fix, and what each one costs. */
export default function PidKnobs({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
