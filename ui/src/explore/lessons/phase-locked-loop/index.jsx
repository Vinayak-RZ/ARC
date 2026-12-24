import { useMemo, useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { RADIO, follow, hear, message, rate, settles, slipsPerSecond } from "./maths.js";
import { Dials } from "./Dials.jsx";

const deg = (r) => (r * 180) / Math.PI;
const inDegrees = (pts) => pts.map(([t, g]) => [t, deg(g)]);
const BEST = Math.min(...Array.from({ length: 60 }, (_, i) => hear(40 + i * 8).miss));

function useGap() {
  const [pull, setPull] = useState(130);
  const offset = 100;
  const gap = settles(offset, pull);
  const d = deg(gap);
  const done = d <= 10;
  return {
    say: done
      ? { tone: "good", text: `Same speed, and only ${Math.round(d)}° behind. A strong pull needs just a small gap to do its work.` }
      : { tone: "warn", text: `It has matched the speed, but it stays ${Math.round(d)}° behind. That gap is what keeps pushing it to run faster.` },
    left: { title: "A moment after the station moved by 100 Hz", chart: <Dials gap={gap} locked /> },
    right: { title: "How far behind it is, as time passes", chart: (
      <LineChart label={`Settles ${Math.round(d)} degrees behind`} x={[0, 10]} y={[0, 90]} yTicks={[0, 30, 60, 90]} xLabel="time (ms)" yLabel="behind (°)" lines={[{ points: inDegrees(follow(offset, pull, 10)) }]} dots={[{ x: 10, y: deg(follow(offset, pull, 10).at(-1)[1]), tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Pull" value={pull} min={110} max={900} step={5} shown={`${pull} Hz`} onChange={setPull} />,
    goal: { text: "Bring the gap below 10°.", done },
    why: [
      ["The gap makes the voltage that speeds the oscillator up", "\\dot\\theta = 2\\pi\\Delta f - K\\sin\\theta", "it settles when the two sides cancel"],
      ["So the gap that stays is", "\\sin\\theta = \\frac{2\\pi\\Delta f}{K}", `100 ÷ ${pull} = ${(offset / pull).toFixed(2)}, which is ${Math.round(d)}°. The pull here is K ÷ 2π`],
    ],
  };
}

function useLoss() {
  const [offset, setOffset] = useState(60);
  const pull = 100;
  const gap = settles(offset, pull);
  const slips = slipsPerSecond(offset, pull);
  const edge = gap == null && slips < 1;
  let say;
  if (edge) say = { tone: "warn", text: "Right at the limit. The two just touch, so the slightest nudge would break it." };
  else if (gap == null) say = { tone: "bad", text: `Lost it. The pull is never enough, so it slips a whole turn ${Math.round(slips)} times a second.` };
  else say = { tone: gap > 1 ? "warn" : "good", text: `Locked, ${Math.round(deg(gap))}° behind. ${gap > 1 ? "It is close to the most it can pull." : "There is pull to spare."}` };
  return {
    say,
    left: { title: "Is it catching up or falling behind?", chart: (
      <LineChart label={gap == null ? "The curve never reaches zero" : `The curve crosses zero at ${Math.round(deg(gap))} degrees`} x={[0, 360]} y={[-120, 280]} xTicks={[0, 90, 180, 270, 360]} yTicks={[-100, 0, 100, 200]} xLabel="how far behind (°)" yLabel="falling behind (Hz)" lines={[{ points: sample((a) => rate((a * Math.PI) / 180, offset, pull) / (2 * Math.PI), 0, 360), tone: gap == null ? "second" : "good" }]} marks={[{ y: 0, label: "keeping up" }]} dots={gap == null ? [] : [{ x: deg(gap), y: 0, tone: "good", label: "rests here" }]} />
    ) },
    right: { title: "How far behind it is, as time passes", chart: (
      <LineChart label={gap == null ? "The gap grows without end" : "The gap settles"} x={[0, 40]} y={[0, 1080]} yTicks={[0, 360, 720, 1080]} xLabel="time (ms)" yLabel="behind (°)" lines={[{ points: inDegrees(follow(offset, pull, 40)), tone: gap == null ? "second" : "good" }]} />
    ) },
    controls: <Slider label="Station moves" value={offset} min={0} max={200} step={2} shown={`${offset} Hz`} onChange={setOffset} />,
    goal: { text: "The pull is fixed at 100 Hz. Move the station until lock is lost.", done: gap == null && !edge },
    why: [
      ["The most it can pull is when it is 90° behind", "|\\Delta f| \\le \\frac{K}{2\\pi}", "100 Hz here. This is the lock range"],
      ["Past that it slips whole turns", "f_{slip} = \\sqrt{\\Delta f^2 - (K/2\\pi)^2}", gap == null ? `√(${offset}² − 100²) = ${Math.round(slips)} a second` : "none while it is locked"],
    ],
  };
}

function useRadio() {
  const [pull, setPull] = useState(500);
  const { points, miss } = useMemo(() => hear(pull), [pull]);
  const best = miss < BEST * 1.06;
  const curve = useMemo(() => sample((p) => hear(p).miss, 45, 600, 90), []);
  const low = curve.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
  let say;
  if (best) say = { tone: "good", text: "About as clear as it gets. Quick enough for the message, slow enough to smooth out the noise." };
  else if (pull > low) say = { tone: "warn", text: "It chases every bit of noise. The message is in there, buried under hiss." };
  else say = { tone: "warn", text: "Smooth, but too slow. Each change arrives late and rounded off." };
  return {
    say,
    left: { title: "The message sent, and what the loop hears", chart: (
      <LineChart label={`Output misses the message by ${miss.toFixed(0)} hertz on average`} x={[0, 100]} y={[-150, 150]} yTicks={[-100, 0, 100]} xLabel="time (ms)" yLabel="frequency shift (Hz)" lines={[{ points, tone: best ? "good" : "second" }, { points: sample((t) => message(Math.min(99.99, t)), 0, 100, 1000), tone: "ghost" }]} />
    ) },
    right: { title: "How wrong it is, for every pull", chart: (
      <LineChart label="Error against pull, lowest in the middle" x={[45, 600]} y={[0, 60]} xTicks={[100, 200, 300, 400, 500, 600]} xLabel="pull (Hz)" yLabel="typical error (Hz)" lines={[{ points: curve }]} dots={[{ x: pull, y: miss, tone: best ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Pull" value={pull} min={45} max={600} step={5} shown={`${pull} Hz`} onChange={setPull} />,
    goal: { text: "Find the pull that hears the message best.", done: best },
    why: [
      ["The voltage that keeps the oscillator in step is the message", "v(t) \\propto m(t)", "so a phase-locked loop is an FM receiver"],
      ["It settles in about", "\\tau = \\frac{1}{K}", `${(1000 / (2 * Math.PI * pull)).toFixed(1)} ms now, against bits of ${RADIO.bitMs} ms. More pull is faster, and lets in more noise`],
    ],
  };
}

const STEPS = [
  { id: "gap", tab: "Catching up", q: "How does it match a new speed?", intro: "Your radio has its own oscillator. It compares itself with the signal and speeds up when it falls behind.", use: useGap },
  { id: "loss", tab: "Losing it", q: "How far can the station move?", intro: "The pull grows as the gap grows, but only up to a quarter turn. After that it gets weaker again.", use: useLoss },
  { id: "radio", tab: "Listening", q: "Why not pull as hard as you can?", intro: "FM sends its message by moving the station's frequency. The loop follows, and its own voltage is the message.", use: useRadio },
];

/** Locking on to a signal: the phase-locked loop, lock range, and FM reception in noise. */
export default function PhaseLockedLoop({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
