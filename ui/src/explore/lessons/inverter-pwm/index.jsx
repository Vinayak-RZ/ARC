import { useMemo, useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { FourSwitches, WaveSizes } from "./charts.jsx";
import { distortion, filterParts, filtered, harmonics, pwmPieces, size, squarePieces, triangle, waveAt } from "./maths.js";
import { sayCarrier, sayFilter, sayPulses, saySwap } from "./say.js";
import "./pwm.css";

const VDC = 400;
const F = 50;
const OHMS = 10;
const START = 500; // Hz, the small filter used in steps 2 and 4
const MS = 1000 / F;
const VOLTS = [-600, -400, -200, 0, 200, 400, 600];
const steps = (pieces, k = VDC) => pieces.flatMap(([a, b, v]) => [[a * MS, v * k], [b * MS, v * k]]);
const curve = (terms) => sample((t) => VDC * waveAt(terms, t / MS), 0, MS, 300);
const zero = (end) => ({ points: [[0, 0], [end, 0]], tone: "ghost" });
const SQUARE = harmonics(squarePieces, 99);
const parts = (corner) => { const { L, C } = filterParts(corner, OHMS); return `${(L * 1000).toFixed(1)} mH and ${(C * 1e6).toFixed(0)} µF`; };

function useSwap() {
  const [flip, setFlip] = useState(16);
  const [t, setT] = useState(6);
  const forward = Math.floor(t / flip) % 2 === 0;
  const wave = Array.from({ length: Math.ceil(40 / flip) }, (_, n) => [n * flip, (n + 1) * flip, n % 2 ? -VDC : VDC]).flatMap(([a, b, v]) => [[a, v], [b, v]]);
  return {
    say: saySwap({ flip }),
    left: { title: "Where the current goes", chart: <FourSwitches forward={forward} /> },
    right: {
      title: "Voltage on the load. Drag the dot",
      chart: (
        <LineChart
          x={[0, 40]} y={[-600, 600]} yTicks={VOLTS} xLabel="time (ms)" yLabel="volts" lines={[zero(40), { points: wave }]}
          areas={[{ points: wave.map(([x, v]) => [x, Math.max(0, v)]) }, { points: wave.map(([x, v]) => [x, Math.min(0, v)]), tone: "second" }]}
          dots={[{ x: t, y: forward ? VDC : -VDC, label: forward ? "S1 and S4" : "S2 and S3", onMove: setT }]} label="Voltage on the load against time"
        />
      ),
    },
    controls: <Slider label="Swap every" value={flip} min={4} max={20} step={0.5} shown={`${flip} ms`} onChange={setFlip} />,
    goal: { text: "Make 50 Hz, the frequency of the mains.", done: flip === 10 },
    why: [
      ["Frequency", "f = \\frac{1}{2\\,t_{\\text{swap}}}", `1 ÷ (2 × ${flip} ms) = ${(500 / flip).toFixed(1)} Hz`],
      ["Two switches on one side are never closed together", "S_1 + S_2 = 1", "that would short the supply. Real drives leave a short gap, called dead time. With an inductive load each switch also needs a diode across it, left out here"],
    ],
  };
}

function useFilter() {
  const [corner, setCorner] = useState(START);
  const after = useMemo(() => filtered(SQUARE, F, corner), [corner]);
  const left = distortion(after);
  const { L } = filterParts(corner, OHMS);
  const say = sayFilter({ corner, left, mH: L * 1000, grown: START / corner });
  return {
    say,
    left: {
      title: "Output after the filter",
      chart: <LineChart x={[0, MS]} y={[-600, 600]} yTicks={VOLTS} xLabel="time (ms)" yLabel="volts" lines={[zero(MS), { points: steps(squarePieces), tone: "ghost" }, { points: curve(after) }]} label="Filtered output against time, with the square wave behind it" />,
    },
    right: { title: "The waves inside it, before and after", chart: <WaveSizes sizes={size(SQUARE)} f={F} corner={corner} top={1000} tone={say.tone} /> },
    controls: <Slider label="Filter blocks above" value={corner} min={50} max={500} step={5} shown={`${corner} Hz`} onChange={setCorner} />,
    goal: { text: "Get the unwanted part below 10%, and watch what the filter costs.", done: left < 0.1 },
    why: [
      ["Waves inside a square wave", "v = \\frac{4V_{dc}}{\\pi}\\left(\\sin\\omega t + \\tfrac13\\sin 3\\omega t + \\tfrac15\\sin 5\\omega t + \\dots\\right)", "the extra ones are called harmonics, and their total share is the total harmonic distortion"],
      ["Filter parts for a 10 Ω load", "L = \\frac{\\sqrt2 R}{\\omega_c},\\quad C = \\frac{1}{\\sqrt2 R\\,\\omega_c}", `${parts(corner)}. It fades gradually rather than cutting off at ${corner} Hz`],
    ],
  };
}

const SHOWN_MF = 15;

function usePulses() {
  const [m, setM] = useState(0.5);
  const [t, setT] = useState(3);
  const pulses = steps(pwmPieces(m, SHOWN_MF));
  const sine = (k) => sample((x) => k * m * Math.sin((2 * Math.PI * x) / MS), 0, MS, 160);
  return {
    say: sayPulses({ m, vdc: VDC }),
    left: {
      title: "The sine you want, against a fast triangle",
      chart: (
        <LineChart
          x={[0, MS]} y={[-1.2, 1.2]} yTicks={[-1, -0.5, 0, 0.5, 1]} xLabel="time (ms)" lines={[zero(MS), { points: sample((x) => triangle(x / MS, SHOWN_MF), 0, MS, SHOWN_MF * 40), tone: "ghost" }, { points: sine(1), tone: "second" }]}
          marks={[{ x: t }]} dots={[{ x: t, y: m * Math.sin((2 * Math.PI * t) / MS), tone: "second", label: m * Math.sin((2 * Math.PI * t) / MS) > triangle(t / MS, SHOWN_MF) ? "sine above" : "sine below", onMove: setT }]}
          label="Sine wave and triangle wave against time"
        />
      ),
    },
    right: {
      title: "Sine above: plus. Sine below: minus",
      chart: <LineChart x={[0, MS]} y={[-600, 600]} yTicks={VOLTS} xLabel="time (ms)" yLabel="volts" lines={[zero(MS), { points: pulses }, { points: sine(VDC), tone: "second" }]} marks={[{ x: t }]} label="Pulses on the load, and their average, against time" />,
    },
    controls: <Slider label="Sine height" value={m} min={0} max={1} step={0.01} shown={m.toFixed(2)} onChange={setM} />,
    goal: { text: "Make a peak of 325 V, the same as a 230 V mains supply.", done: Math.abs(m * VDC - 325) < 5 },
    why: [
      ["Peak of the wanted wave", "\\hat{V}_1 = m\\,V_{dc}", `m is the modulation index: ${m.toFixed(2)} × ${VDC} V = ${(m * VDC).toFixed(0)} V, or ${((m * VDC) / Math.SQRT2).toFixed(0)} V rms`],
      ["Average over one triangle", "\\bar{v} = V_{dc}\\,\\frac{v_{\\text{sine}}}{v_{\\text{triangle}}}", "holds while m is 1 or less. Beyond that pulses merge, and low harmonics come back"],
    ],
  };
}

const SMALL_SQUARE = filtered(SQUARE, F, START);
const SQUARE_LEFT = distortion(SMALL_SQUARE);
const SQUARE_CURVE = curve(SMALL_SQUARE);

function useCarrier() {
  const [mf, setMf] = useState(21);
  const { raw, out, left } = useMemo(() => {
    const terms = harmonics(pwmPieces(0.8, mf), 3 * mf + 10);
    const after = filtered(terms, F, START);
    return { raw: size(terms), out: curve(after), left: distortion(after) };
  }, [mf]);
  const hz = mf * F;
  const say = sayCarrier({ hz, left, square: SQUARE_LEFT });
  return {
    say,
    left: {
      title: "After the small filter: pulses, and a square wave in grey",
      chart: <LineChart x={[0, MS]} y={[-600, 600]} yTicks={VOLTS} xLabel="time (ms)" yLabel="volts" lines={[zero(MS), { points: SQUARE_CURVE, tone: "ghost" }, { points: out }]} label="Filtered pulses against time, with a filtered square wave behind" />,
    },
    right: { title: "The waves inside the pulses, before and after", chart: <WaveSizes sizes={raw} f={F} corner={START} top={4000} tone={say.tone} /> },
    controls: <Slider label="Triangle speed" value={mf} min={9} max={69} step={2} shown={`${(hz / 1000).toFixed(2)} kHz`} onChange={setMf} />,
    goal: { text: "Get the unwanted part below 5% without changing the filter.", done: left < 0.05 },
    why: [
      ["Where the unwanted waves land", "f = f_c,\\; f_c \\pm 2f_1,\\; \\dots", `around the carrier at ${hz} Hz, then around its multiples. A faster carrier moves them and does not shrink them`],
      ["The filter is the small one", "\\frac{f_c}{f_1} = m_f", `${mf} here, with ${parts(START)}. The square wave would need about ${parts(75)}, and would still leave 9%`],
    ],
  };
}

const STEPS = [
  { id: "swap", tab: "Swap", q: "How do four switches make AC?", intro: "The supply only ever pushes one way. Four switches can turn the load around, so it feels the push from one side and then the other.", use: useSwap },
  { id: "filter", tab: "Smooth it", q: "Why not just smooth the square wave?", intro: "A square wave is the sine you want plus smaller, faster ones. A filter holds back the fast ones: the lower it starts to block, the more it stops.", use: useFilter },
  { id: "pulses", tab: "Pulses", q: "Can the pulses follow a sine?", intro: "Swap many times in each cycle instead of once. A fast triangle decides when: the switches push one way while the sine is above it, and the other way while it is below.", use: usePulses },
  { id: "carrier", tab: "Go faster", q: "Why bother with all those pulses?", intro: "Go back to the small filter that failed on the square wave, and feed it pulses instead. The triangle is called the carrier. Change how fast it runs.", use: useCarrier },
];

const NOTE = "These numbers are worked out in your browser and are unchecked. They assume ideal switches, a 10 Ω load and a steady 400 V supply.";

/** Single-phase inverter: square wave, harmonics and filter, then sine-triangle PWM. */
export default function InverterPwm({ onDone }) {
  return <Lesson steps={STEPS} note={NOTE} onDone={onDone} />;
}
