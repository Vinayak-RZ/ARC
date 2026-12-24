import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { MIX, alias, mixed, rebuilt, sampleTimes } from "./maths.js";
import { Wheel } from "./Wheel.jsx";

const sine = (f) => (t) => Math.sin(2 * Math.PI * f * t);
const F = 3;

function useSamples() {
  const [fs, setFs] = useState(4);
  const a = alias(F, fs);
  const right = fs > 2 * F;
  const edge = Math.abs(fs - 2 * F) < 1e-9;
  const times = sampleTimes(fs, 2);
  let say;
  if (right) say = { tone: "good", text: `${fs.toFixed(1)} samples a second is enough. Only the real wave fits these dots.` };
  else if (edge) say = { tone: "warn", text: "Exactly two samples per cycle, and every one lands on zero. The wave has vanished." };
  else say = { tone: "warn", text: `The dots also fit a slow wave of ${Math.abs(a).toFixed(1)} Hz, and that is what you would rebuild. The real one is ${F} Hz.` };
  return {
    say,
    left: { title: "What really happened, and when you looked", chart: (
      <LineChart label={`A 3 hertz wave with ${times.length} samples`} x={[0, 2]} y={[-1.3, 1.3]} yTicks={[-1, 0, 1]} xLabel="time (s)" lines={[{ points: sample(sine(F), 0, 2, 500), tone: "ghost" }]} dots={times.map((t) => ({ x: t, y: sine(F)(t), tone: right ? "good" : "second" }))} />
    ) },
    right: { title: "The wave you rebuild from the dots alone", chart: (
      <LineChart label={`Rebuilt wave of ${Math.abs(a).toFixed(1)} hertz`} x={[0, 2]} y={[-1.3, 1.3]} yTicks={[-1, 0, 1]} xLabel="time (s)" lines={[{ points: sample(sine(edge ? 0 : a), 0, 2, 500), tone: right ? "good" : "second" }]} dots={times.map((t) => ({ x: t, y: sine(F)(t), tone: right ? "good" : "second" }))} />
    ) },
    controls: <Slider label="Samples" value={fs} min={2} max={16} step={0.1} shown={`${fs.toFixed(1)} per s`} onChange={setFs} />,
    goal: { text: "Sample just fast enough to get the real 3 Hz wave back.", done: right && fs <= 8 },
    why: [
      ["You need more than two samples per cycle", "f_s > 2f", `here more than ${2 * F} a second (the Nyquist rate)`],
      ["Slower than that, you see this instead", "f_{seen} = \\left|f - k f_s\\right|", `the closest one to zero: ${Math.abs(a).toFixed(1)} Hz. It is called an alias`],
    ],
  };
}

function useWheel() {
  const [turns, setTurns] = useState(3);
  const fps = 24;
  const seems = alias(turns, fps);
  let say;
  if (Math.abs(seems) < 0.05) say = { tone: "good", text: `It turns ${Math.round(turns)} times a second, and on film it stands still. Each frame catches it after a full turn.` };
  else if (Math.abs(Math.abs(seems) - fps / 2) < 0.05) say = { tone: "warn", text: "Half a turn per frame. It flickers, and you cannot tell which way it goes." };
  else if (seems < 0) say = { tone: "good", text: `It turns ${turns.toFixed(1)} times a second, but on film it creeps backwards ${Math.abs(seems).toFixed(1)} times a second.` };
  else if (turns > fps) say = { tone: "warn", text: `It turns ${turns.toFixed(1)} times a second, but on film only ${seems.toFixed(1)}.` };
  else say = { tone: "warn", text: `Less than half a turn between frames, so the film shows the truth: ${turns.toFixed(1)} turns a second.` };
  return {
    say,
    left: { title: "Eight frames of a film, 24 frames a second", chart: <Wheel turns={turns} fps={fps} seems={seems} /> },
    right: { title: "How fast it seems to turn", chart: (
      <LineChart label={`Seems to turn ${seems.toFixed(1)} times a second`} x={[0, 36]} y={[-15, 15]} xTicks={[0, 12, 24, 36]} yTicks={[-12, 0, 12]} xLabel="real turns per second" yLabel="turns seen on film" lines={[{ points: [[0, 0], [12, 12]] }, { points: [[12, -12], [36, 12]] }]} dots={[{ x: turns, y: seems, tone: seems < 0 ? "second" : "good" }]} />
    ) },
    controls: <Slider label="Wheel" value={turns} min={0} max={36} step={0.5} shown={`${turns.toFixed(1)} per s`} onChange={setTurns} />,
    goal: { text: "Make the wheel creep backwards.", done: seems < 0 && seems >= -4 },
    why: [
      ["The camera takes 24 samples a second", "f_{seen} = f - 24k", `${turns.toFixed(1)} − ${24 * Math.round(turns / 24)} = ${seems.toFixed(1)}`],
      ["It is honest only below half the frame rate", "f < \\frac{f_s}{2}", "12 turns a second here"],
    ],
  };
}

function useFilterFirst() {
  const [filter, setFilter] = useState("off");
  const good = filter === "before";
  const input = good ? sine(MIX.slow) : mixed;
  const text = {
    off: "The fast buzz turned into a slow 2 Hz wobble. It now looks like part of the signal.",
    after: "Too late. After sampling, the buzz is a slow 2 Hz wobble, and the filter lets slow things through.",
    before: "Clean. The buzz was removed while it was still fast, so it had no chance to disguise itself.",
  }[filter];
  return {
    say: { tone: good ? "good" : "warn", text },
    left: { title: good ? "The input, with the buzz filtered out" : "The input: a slow wave with a fast buzz", chart: (
      <LineChart label="Input wave with sample points" x={[0, 2]} y={[-1.8, 1.8]} yTicks={[-1, 0, 1]} xLabel="time (s)" lines={[{ points: sample(input, 0, 2, 700), tone: "ghost" }]} dots={sampleTimes(MIX.fs, 2).map((t) => ({ x: t, y: input(t), tone: good ? "good" : "second" }))} />
    ) },
    right: { title: "What you end up with", chart: (
      <LineChart label="Rebuilt wave against the slow wave" x={[0, 2]} y={[-1.8, 1.8]} yTicks={[-1, 0, 1]} xLabel="time (s)" lines={[{ points: sample(sine(MIX.slow), 0, 2, 400), tone: "ghost" }, { points: sample((t) => rebuilt(filter, t), 0, 2, 500), tone: good ? "good" : "second" }]} />
    ) },
    controls: <Choice label="Low-pass filter" value={filter} options={[["off", "None"], ["after", "After sampling"], ["before", "Before sampling"]]} onChange={setFilter} />,
    goal: { text: "Get the slow wave back without the buzz.", done: good },
    why: [
      ["The buzz lands inside the range you keep", "\\left|8 - 10\\right| = 2 \\text{ Hz}", "below the filter's 4 Hz cutoff, so nothing can tell it apart"],
      ["So every converter has a filter in front", "f_{max} < \\frac{f_s}{2}", "it is called an anti-aliasing filter"],
    ],
  };
}

const STEPS = [
  { id: "samples", tab: "Dots", q: "How often must you look?", intro: "A computer never sees a wave. It sees dots, and guesses the wave between them.", use: useSamples },
  { id: "wheel", tab: "Film", q: "Why does the wheel go backwards?", intro: "A film camera samples too. Follow the blue spoke from frame to frame, the way your eye does.", use: useWheel },
  { id: "filter", tab: "Filter first", q: "Can you clean it up later?", intro: "This wave has a fast 8 Hz buzz on it, and you take 10 samples a second. Choose where to filter.", use: useFilterFirst },
];

/** Sampling and false waves: Nyquist rate, aliasing and the anti-aliasing filter. */
export default function Sampling({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
