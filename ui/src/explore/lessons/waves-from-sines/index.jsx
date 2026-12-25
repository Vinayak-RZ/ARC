import { useMemo, useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { distortion, filtered, harmonic, lowpass, neededFor, partial, powerShare, used, wave } from "./maths.js";

const NAMES = { square: "square", triangle: "triangle", saw: "sawtooth" };
const bars = (size, most = 15) => Array.from({ length: most }, (_, i) => i + 1).map((n) => ({ points: [[n - 0.28, 0], [n - 0.28, size(n)], [n + 0.28, size(n)], [n + 0.28, 0]] }));
const target = (kind) => ({ points: sample(wave[kind], 0, 2, 800), tone: "ghost" });

function useAdd() {
  const [n, setN] = useState(1);
  const share = powerShare("square", n);
  const count = used("square", n);
  return {
    say: n === 1
      ? { tone: "warn", text: "One sine has the right rhythm but none of the corners." }
      : { tone: share >= 0.95 ? "good" : "warn", text: `${count} sines added. The sides get steeper and the top gets flatter, but the little peak at each corner never goes away.` },
    left: { title: "The sum so far, over a square wave", chart: (
      <LineChart label={`Sum of ${count} sines against a square wave`} x={[0, 2]} y={[-1.5, 1.5]} yTicks={[-1, 0, 1]} xLabel="cycles" lines={[target("square"), { points: sample((t) => partial("square", n, t), 0, 2, 900) }]} />
    ) },
    right: { title: "The sines going in", chart: (
      <LineChart label={`${count} separate sines, each faster one smaller`} x={[0, 2]} y={[-1.5, 1.5]} yTicks={[-1, 0, 1]} xLabel="cycles" lines={Array.from({ length: Math.min(count, 5) }, (_, i) => 2 * i + 1).map((h) => ({ points: sample((t) => harmonic.square(h) * Math.sin(2 * Math.PI * h * t), 0, 2, 500), tone: h === 1 ? "good" : "second" }))} />
    ) },
    controls: <Slider label="Fastest sine" value={n} min={1} max={25} step={2} shown={`${n}×`} onChange={setN} />,
    goal: { text: "Add enough sines to carry 95% of the square wave's power.", done: share >= 0.95 },
    why: [
      ["Only odd multiples, each one smaller", "x(t) = \\frac{4}{\\pi}\\left(\\sin\\omega t + \\tfrac{1}{3}\\sin 3\\omega t + \\tfrac{1}{5}\\sin 5\\omega t + \\dots\\right)", `up to ${n}× carries ${(share * 100).toFixed(1)}% of the power`],
      ["This is a Fourier series", "x(t) = \\sum_n b_n \\sin n\\omega t", "the corner peaks stay about 9% of the jump, however many you add (the Gibbs effect)"],
    ],
  };
}

function useSpectrum() {
  const [kind, setKind] = useState("square");
  const need = neededFor(kind, 0.95);
  const text = {
    square: "The jumps need many fast sines. They shrink slowly, and only odd multiples appear.",
    saw: "One jump per cycle, and every multiple appears. This one needs the most sines.",
    triangle: "No jumps, only corners. The fast sines are tiny, so a single sine is already close.",
  }[kind];
  return {
    say: { tone: kind === "triangle" ? "good" : "warn", text },
    left: { title: "The wave", chart: <LineChart label={`A ${NAMES[kind]} wave`} x={[0, 2]} y={[-1.5, 1.5]} yTicks={[-1, 0, 1]} xLabel="cycles" lines={[{ points: sample(wave[kind], 0, 2, 800) }]} /> },
    right: { title: "How much of each sine is in it", chart: (
      <LineChart label={`Harmonics of the ${NAMES[kind]} wave`} x={[0, 15.5]} y={[0, 1.4]} xTicks={[1, 3, 5, 7, 9, 11, 13, 15]} xLabel="multiple of the basic frequency" yLabel="size" areas={bars((n) => Math.abs(harmonic[kind](n)))} lines={bars((n) => Math.abs(harmonic[kind](n)))} />
    ) },
    controls: <Choice label="Wave" value={kind} options={[["square", "Square"], ["saw", "Sawtooth"], ["triangle", "Triangle"]]} onChange={setKind} />,
    goal: { text: "Find the wave that needs only one sine to carry 95% of its power.", done: need === 1 },
    why: [
      ["A jump makes them shrink slowly", "|b_n| \\propto \\frac{1}{n}", `${NAMES[kind]}: ${need === 1 ? "the first sine is enough" : `sines up to ${need}× are needed`} for 95%`],
      ["A corner makes them shrink fast", "|b_n| \\propto \\frac{1}{n^2}", "this picture is called the spectrum"],
    ],
  };
}

function useFilter() {
  const [k, setK] = useState(Math.log10(6));
  const fc = 10 ** k;
  const d = distortion(fc);
  const out = useMemo(() => sample((t) => filtered(10 ** k, t), 0, 2, 700), [k]);
  const kept = lowpass(1, fc);
  return {
    say: d < 0.08
      ? { tone: "good", text: `Close to a sine now. The fast sines are almost gone, but so is ${Math.round((1 - kept) * 100)}% of the one you wanted.` }
      : { tone: "warn", text: `The fast sines are ${d > 0.25 ? "mostly still there" : "getting weaker"}, so the corners are ${d > 0.25 ? "only slightly rounded" : "melting away"}.` },
    left: { title: "A square wave after two low-pass filters in a row", chart: <LineChart label={`Filter output, distortion ${Math.round(d * 100)} percent`} x={[0, 2]} y={[-1.5, 1.5]} yTicks={[-1, 0, 1]} xLabel="cycles" lines={[target("square"), { points: out }]} /> },
    right: { title: "What is left of each sine", chart: (
      <LineChart label="Harmonics before and after the filter" x={[0, 15.5]} y={[0, 1.4]} xTicks={[1, 3, 5, 7, 9, 11, 13, 15]} xLabel="multiple of the basic frequency" yLabel="size" areas={bars((n) => harmonic.square(n) * lowpass(n, fc))} lines={bars((n) => harmonic.square(n)).map((b) => ({ ...b, tone: "ghost" }))} />
    ) },
    controls: <Slider label="Cutoff" value={k} min={-0.7} max={1.3} step={0.01} shown={`${fc.toFixed(fc < 1 ? 2 : 1)}×`} onChange={setK} />,
    goal: { text: "Turn the square wave into something close to a sine.", done: d < 0.08 },
    why: [
      ["The filter treats every sine separately", "|H(n)| = \\frac{1}{1 + (n/n_c)^2}", `the first keeps ${Math.round(kept * 100)}%, the third ${Math.round(lowpass(3, fc) * 100)}%`],
      ["How far from a pure sine", "THD = \\frac{\\sqrt{b_3^2 + b_5^2 + \\dots}}{b_1}", `${(d * 100).toFixed(1)}% now, 48.3% before the filter`],
    ],
  };
}

const STEPS = [
  { id: "add", tab: "Add sines", q: "How do smooth waves make a square one?", intro: "Start with one sine. Add faster and smaller ones, and watch the corners appear.", use: useAdd },
  { id: "spectrum", tab: "Spectrum", q: "Which sines are inside a wave?", intro: "Every repeating wave has its own recipe. The bars show how much of each sine goes in.", use: useSpectrum },
  { id: "filter", tab: "Filter", q: "What does a filter really do?", intro: "A low-pass filter shrinks the fast sines and leaves the slow ones. The wave changes shape because its recipe changes.", use: useFilter },
];

/** Building a wave from sines: Fourier series, spectrum and filtering. */
export default function WavesFromSines({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
