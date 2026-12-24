import { useMemo, useState } from "react";
import { bode, closedLoopPoles, closedLoopStep, lead, margins, measure, pairStep, series } from "./maths.js";
import { sayGain, sayLead, sayMargin, sayPole } from "./say.js";
import { MarginChart, PolePlane, ResponseChart } from "./charts.jsx";
import { Lesson, Slider } from "../../kit/Lesson.jsx";

const PLANT = { num: [10], den: [1, 6, 11, 6] };
const LIMIT = 6; // gain at which PLANT reaches the edge (Routh: 6·11 = 6 + 10K)
const SERVO = { num: [20], den: [1, 2, 0] };
const TRAILS = (() => {
  // One continuous line per pole as the gain rises: match each new root to the nearest old one.
  const tracks = closedLoopPoles(PLANT, 0).map((p) => [p]);
  for (let K = 0.02; K <= 12; K *= 1.02) {
    const next = closedLoopPoles(PLANT, K);
    for (const t of tracks) {
      const last = t.at(-1);
      next.sort((a, b) => Math.hypot(a[0] - last[0], a[1] - last[1]) - Math.hypot(b[0] - last[0], b[1] - last[1]));
      t.push(next.shift());
    }
  }
  return tracks;
})();

function usePole() {
  const [pole, setPole] = useState([-1, 3]);
  const [re, im] = pole;
  const move = (r, i) => setPole([Math.round(Math.max(-5.6, Math.min(1, r)) * 20) / 20, Math.round(Math.max(0, Math.min(4, i)) * 20) / 20]);
  const out = pairStep(re, im, { tEnd: 6 });
  const m = re < -0.001 ? measure(out, 1) : { overshoot: 0, settle: null };
  const say = sayPole({ re, im, ...m });
  const wn = Math.hypot(re, im);
  return {
    say,
    left: { title: "Drag the blue cross", chart: <PolePlane poles={im > 0 ? [pole, [re, -im]] : [pole]} onMove={move} /> },
    right: { title: "What the output does", chart: <ResponseChart series={out} tEnd={6} tone={say.tone} settle={m.settle} overshoot={m.overshoot > 2 ? m.peak : null} /> },
    controls: null,
    goal: { text: "Make it settle within 1.5 s with less than 10% overshoot.", done: re < 0 && m.settle != null && m.settle <= 1.5 && m.overshoot < 10 },
    why: [
      ["Distance to the left sets the speed", "t_s \\approx \\frac{4}{\\zeta\\omega_n}", re < 0 ? `4 ÷ ${Math.abs(re).toFixed(2)} = ${(4 / Math.abs(re)).toFixed(1)} s (a rule of thumb)` : "no settling: the pole is not on the left"],
      ["The angle sets the overshoot", "M_p = e^{-\\pi\\zeta/\\sqrt{1-\\zeta^2}}", `ζ = ${(wn ? -re / wn : 0).toFixed(2)}, ωₙ = ${wn.toFixed(2)} rad/s`],
    ],
  };
}

function useGain() {
  const [K, setK] = useState(1);
  const poles = useMemo(() => closedLoopPoles(PLANT, K), [K]);
  const out = useMemo(() => closedLoopStep(PLANT, K, { tEnd: 12 }), [K]);
  const final = (K * 10) / (6 + K * 10);
  const m = K < LIMIT ? measure(out, final) : { overshoot: 0, settle: null };
  const say = sayGain({ K, limit: LIMIT, final, overshoot: m.overshoot });
  return {
    say,
    left: { title: "Where the poles go", chart: <PolePlane poles={poles} trails={TRAILS} /> },
    right: { title: "What the output does", chart: <ResponseChart series={out} tEnd={12} tone={say.tone} settle={m.settle} /> },
    controls: <Slider label="Gain K" value={K} min={0.2} max={8} step={0.1} shown={K.toFixed(1)} onChange={setK} />,
    goal: { text: "Find the gain where it rings forever without growing.", done: Math.abs(K - LIMIT) < 0.05 },
    why: [
      ["The loop you are driving", "G(s) = \\frac{10}{(s+1)(s+2)(s+3)}", "with feedback straight from the output"],
      ["Poles of the closed loop", "1 + K\\,G(s) = 0", `stable while K is below ${LIMIT} (Routh gives the same)`],
    ],
  };
}

function useMargin() {
  const [K, setK] = useState(1.5);
  const [delay, setDelay] = useState(0);
  const curve = useMemo(() => bode(PLANT, K, { delay }), [K, delay]);
  const margin = margins(curve);
  const out = useMemo(() => closedLoopStep(PLANT, K, { delay, tEnd: 12 }), [K, delay]);
  const say = sayMargin(margin);
  return {
    say,
    left: { title: "Room left before it goes unstable", chart: <MarginChart curve={curve} margin={margin} tone={say.tone} /> },
    right: { title: "What the output does", chart: <ResponseChart series={out} tEnd={12} tone={say.tone} /> },
    controls: (
      <>
        <Slider label="Gain K" value={K} min={0.8} max={8} step={0.1} shown={K.toFixed(1)} onChange={setK} />
        <Slider label="Delay" value={delay} min={0} max={1.4} step={0.02} shown={`${delay.toFixed(2)} s`} onChange={setDelay} />
      </>
    ),
    goal: { text: "Use up the whole margin with delay alone. Watch which line moves.", done: delay > 0 && margin.pm != null && margin.pm <= 0 },
    why: [
      ["Phase margin", "PM = 180^\\circ + \\angle L(j\\omega_{gc})", margin.pm == null ? "the gain never reaches ×1" : `${margin.pm.toFixed(1)}° at ${margin.wg.toFixed(2)} rad/s`],
      ["What delay does", "\\angle e^{-j\\omega T} = -\\omega T", "it lowers the phase and leaves the gain alone"],
    ],
  };
}

function useLead() {
  const [degrees, setDegrees] = useState(0);
  const before = useMemo(() => {
    const curve = bode(SERVO, 1);
    const out = closedLoopStep(SERVO, 1, { tEnd: 5 });
    return { curve, out, pm: margins(curve).pm, overshoot: measure(out, 1).overshoot };
  }, []);
  const comp = lead(degrees, 6.7);
  const now = useMemo(() => {
    const g = series(SERVO, lead(degrees, 6.7));
    const curve = bode(g, 1);
    const out = closedLoopStep(g, 1, { tEnd: 5 });
    return { curve, out, margin: margins(curve), overshoot: measure(out, 1).overshoot };
  }, [degrees]);
  const say = sayLead({ degrees, before, after: { pm: now.margin.pm, overshoot: now.overshoot } });
  return {
    say,
    left: { title: "The lead lifts the phase", chart: <MarginChart curve={now.curve} ghost={before.curve} margin={now.margin} tone={say.tone} /> },
    right: { title: "What the output does", chart: <ResponseChart series={now.out} ghost={before.out} tEnd={5} tone={say.tone} /> },
    controls: <Slider label="Phase added" value={degrees} min={0} max={60} step={1} shown={`${degrees}°`} onChange={setDegrees} />,
    goal: { text: "Get at least 60° to spare.", done: now.margin.pm >= 60 },
    why: [
      ["The loop being fixed", "G(s) = \\frac{20}{s(s+2)}", "fast, but it rings"],
      ["Your lead compensator", "D(s) = \\frac{Ts+1}{\\alpha Ts+1}", degrees < 1 ? "add some phase to see its values" : `T = ${comp.T.toFixed(3)} s, α = ${comp.a.toFixed(3)}`],
    ],
  };
}

const STEPS = [
  { id: "pole", tab: "Poles", q: "What does a pole do?", intro: "A system's poles decide how it reacts. Ask for 1 and watch how the output gets there.", use: usePole },
  { id: "gain", tab: "Gain", q: "What if I turn up the gain?", intro: "Now close a feedback loop. Gain is how hard it reacts to an error, and it moves the poles along these tracks.", use: useGain },
  { id: "margin", tab: "Margin", q: "How close am I to trouble?", intro: "Where the gain line crosses ×1, look down at the phase. The room above −180° is your safety margin.", use: useMargin },
  { id: "lead", tab: "Fix it", q: "How do I fix a loop that rings?", intro: "A lead compensator pushes the phase up just where it is needed. The grey curves show the loop without it.", use: useLead },
];

const NOTE = "These numbers are worked out in your browser and are unchecked. Use Control Studio's Build view to have Arc check a design.";

/** The feedback loop: poles, gain, margins and a lead compensator. */
export default function FeedbackLoop({ onDone }) {
  return <Lesson steps={STEPS} note={NOTE} onDone={onDone} />;
}
