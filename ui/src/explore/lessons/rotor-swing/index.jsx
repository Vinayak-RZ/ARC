import { useMemo, useState } from "react";
import { Play } from "lucide-react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { areas, critical, criticalBySwing, deg, lastAngle, rad, startAngle, swing } from "./maths.js";
import { BUY, GRIP, LINE, SWING } from "./cases.js";
import { sayBuy, sayFault, sayGrip, sayLine } from "./say.js";
import { PowerAngle, Rotor } from "./pictures.jsx";
import { usePlay } from "./usePlay.js";

const s3 = (v) => `${v.toFixed(3)} s`;

function useGrip() {
  const [Pm, setPm] = useState(GRIP.start.Pm);
  const m = { ...GRIP, Pm };
  const a = startAngle(m);
  const angle = a == null ? null : deg(a);
  const pull = angle == null ? 1.8 * Math.sin(rad(130)) : Pm;
  return {
    say: sayGrip({ Pm, angle }),
    left: { title: "The rotor, seen from its end", chart: <Rotor angle={angle ?? 130} lost={angle == null} steam={Pm} pull={pull} label={angle == null ? "slipping" : `${Math.round(angle)}° ahead`} /> },
    right: { title: "How hard the grid pulls at each angle", chart: <PowerAngle m={m} now={[angle ?? 130, pull]} lost={angle == null} /> },
    controls: <Slider label="Steam power" value={Pm} {...GRIP.controls.Pm} shown={`×${Pm.toFixed(2)}`} onChange={setPm} />,
    goal: { text: "Send as much power as you can without the rotor slipping.", done: GRIP.done({ Pm }) },
    why: [
      ["Pull against angle (the power-angle curve)", "P_e = P_{max}\\sin\\delta", `P_max = 1.80. ${angle == null ? "No angle gives this much power" : `1.80 × sin ${angle.toFixed(1)}° = ${Pm.toFixed(2)}`}`],
      ["Where it settles", "\\delta_0 = \\sin^{-1}\\frac{P_m}{P_{max}}", angle == null ? "no answer: P_m is above P_max" : `δ₀ = ${angle.toFixed(1)}°. Past 90° the pull gets weaker, so it cannot rest there`],
    ],
  };
}

/** Everything the two fault steps share: the areas, the simulated swing, and what to draw at this moment. */
function useFault(m, clear, key) {
  const area = useMemo(() => areas(m, clear), [m, clear]);
  const run = useMemo(() => swing(m, clear, { tEnd: 2.2 }), [m, clear]);
  const { point, play } = usePlay(run.points, key);
  const lost = area.peak == null;
  const start = deg(startAngle(m));
  const peak = m.Ppost ?? m.Pmax;
  const angle = point ? point[1] : deg(area.peak ?? area.last);
  const faulted = point != null && point[0] < clear;
  const pull = faulted ? 0 : peak * Math.sin(rad(angle));
  const label = point ? (faulted ? "fault: no pull" : `${Math.round(angle)}° ahead`) : lost ? `still moving at ${Math.round(angle)}°` : `furthest: ${Math.round(angle)}°`;
  const red = lost && (point == null || angle > deg(area.last));
  return {
    area, start, play, run,
    rotor: <Rotor angle={angle} start={start} lost={red} band={!faulted} steam={m.Pm} pull={pull} label={label} />,
    now: [angle, pull],
  };
}

const PlayButton = ({ onClick }) => <button type="button" className="button-secondary rs-play" onClick={onClick}><Play size={15} aria-hidden /> Play the swing, slowed down</button>;

const areaWhy = (m, clear, area) => {
  const c = critical(m);
  return [
    ["Energy gained while the fault lasts", "A_1 = P_m(\\delta_c - \\delta_0)", `cleared at δc = ${deg(area.clear).toFixed(1)}°, A₁ = ${area.gained.toFixed(3)}${area.turn > area.clear ? `, counting the stretch up to ${deg(area.turn).toFixed(1)}° where the pull is still too weak` : ""}`],
    ["The most it can give back", "A_2 = \\int_{\\delta_c}^{\\delta_{max}} (P_{max}\\sin\\delta - P_m)\\,d\\delta", `up to δmax = ${deg(area.last).toFixed(1)}°, A₂ = ${Math.max(0, area.room).toFixed(3)}. In step while A₂ ≥ A₁ (the equal-area criterion)`],
    ["The last safe angle", "\\cos\\delta_{cr} = \\frac{P_m(\\delta_{max}-\\delta_0)}{P_{max}} + \\cos\\delta_{max}", `δcr = ${deg(c.angle).toFixed(1)}°, where the two areas are equal. P_max is the peak after the fault`],
    ["The last safe moment", "t_{cr} = \\sqrt{\\frac{4H(\\delta_{cr}-\\delta_0)}{\\omega_s P_m}}", `${s3(c.time)} from the areas, ${s3(criticalBySwing(m))} from stepping through the swing equation`],
  ];
};

function useSwing() {
  const [clear, setClear] = useState(SWING.start.clear);
  const f = useFault(SWING, clear, clear);
  return {
    say: sayFault({ clear, area: f.area, start: f.start, deg }),
    left: { title: "The rotor after the fault", chart: f.rotor },
    right: { title: "Energy gained, energy given back", chart: <PowerAngle m={SWING} area={f.area} now={f.now} lost={f.area.peak == null} limit={deg(f.area.last)} /> },
    controls: (
      <>
        <Slider label="Cleared after" value={clear} {...SWING.controls.clear} shown={`${clear.toFixed(2)} s`} onChange={setClear} />
        <PlayButton onClick={f.play} />
      </>
    ),
    goal: { text: "Find the last safe moment: the longest fault the rotor comes back from.", done: SWING.done({ clear }) },
    why: areaWhy(SWING, clear, f.area),
  };
}

function useBuy() {
  const [H, setH] = useState(BUY.start.H);
  const [Pm, setPm] = useState(BUY.start.Pm);
  const m = useMemo(() => ({ ...BUY, H, Pm }), [H, Pm]);
  const c = critical(m);
  const runs = useMemo(() => [c.time - 0.003, c.time + 0.003].map((t) => swing(m, t, { tEnd: 2 }).points), [m, c.time]);
  const bySwing = useMemo(() => criticalBySwing(m), [m]);
  return {
    say: sayBuy({ time: c.time, H, Pm }),
    left: { title: "At the last moment the two areas are equal", chart: <PowerAngle m={m} area={{ ...areas(m, c.time), peak: null }} now={[deg(c.angle), m.Pmax * Math.sin(c.angle)]} limit={deg(lastAngle(m))} /> },
    right: {
      title: "Just in time, and just too late",
      chart: (
        <LineChart
          x={[0, 2]} y={[-120, 240]} xLabel="time since the fault (s)" yLabel="rotor angle" yTicks={[-120, -60, 0, 60, 120, 180, 240]} fmtY={(v) => `${v}°`}
          lines={[{ points: runs[1], tone: "bad" }, { points: runs[0], tone: "good" }]}
          marks={[{ x: c.time, label: `clear by ${c.time.toFixed(2)} s` }]}
          label="Rotor angle against time for a fault cleared just in time and just too late"
        />
      ),
    },
    controls: (
      <>
        <Slider label="Rotor inertia" value={H} {...BUY.controls.H} shown={`${H.toFixed(1)} s`} onChange={setH} />
        <Slider label="Steam power" value={Pm} {...BUY.controls.Pm} shown={`×${Pm.toFixed(2)}`} onChange={setPm} />
      </>
    ),
    goal: { text: "Buy at least 0.35 s to clear the fault. See how far inertia alone gets you.", done: BUY.done({ H, Pm }) },
    why: [
      ["Inertia, as a time (H)", "H = \\frac{\\text{stored spin energy}}{\\text{rating}}", `${H.toFixed(1)} s: how long the spin alone could supply full rating`],
      ["The last safe moment", "t_{cr} = \\sqrt{\\frac{4H(\\delta_{cr}-\\delta_0)}{\\omega_s P_m}}", `${s3(c.time)} from the areas, ${s3(bySwing)} from the simulation. Twice the inertia gives only √2 times as long`],
    ],
  };
}

const BOTH = { ...LINE, Ppost: LINE.Pmax };

function useLine() {
  const [clear, setClear] = useState(LINE.start.clear);
  const [back, setBack] = useState(false);
  const m = back ? BOTH : LINE;
  const f = useFault(m, clear, `${clear} ${back}`);
  return {
    say: sayLine({ clear, area: f.area, start: f.start, deg, lineBack: back }),
    left: { title: "The rotor after the fault", chart: f.rotor },
    right: { title: back ? "Both lines pull again" : "One line pulls less (grey: both lines)", chart: <PowerAngle m={m} area={f.area} now={f.now} lost={f.area.peak == null} ghost={!back} limit={deg(f.area.last)} /> },
    controls: (
      <>
        <Slider label="Cleared after" value={clear} {...LINE.controls.clear} shown={`${clear.toFixed(2)} s`} onChange={setClear} />
        <Choice label="Lines left" value={back} options={[[false, "One"], [true, "Both"]]} onChange={setBack} />
      </>
    ),
    goal: { text: "With one line left, find the new last safe moment.", done: !back && LINE.done({ clear }) },
    why: areaWhy(m, clear, f.area),
  };
}

const STEPS = [
  { id: "grip", tab: "The pull", q: "What keeps the rotor in step?", intro: "Steam pushes the rotor ahead of the grid. Magnetism pulls it back, like a stretched band. We ride along with the grid here, so the steady spin is hidden.", use: useGrip },
  { id: "fault", tab: "A fault", q: "What if the pull is cut?", intro: "A short circuit at the generator stops power leaving, but the steam keeps pushing. Choose how long the fault lasts.", use: useSwing },
  { id: "time", tab: "More time", q: "What buys more time?", intro: "Relays and breakers need time to act. These are two things that change how much they get.", use: useBuy },
  { id: "line", tab: "A lost line", q: "What if a line is lost too?", intro: "Two lines carried the power. The fault was on one of them, so clearing it also switches that line off.", use: useLine },
];

const NOTE = "These numbers are worked out in your browser and are unchecked. The model is one generator on a very strong grid, with no damping and steady steam, so it only judges the first swing. A real machine can survive that and still slip later.";

/** Rotor angle stability: the pull, a fault, the last safe clearing time, and losing a line. */
export default function RotorSwing({ onDone }) {
  return <Lesson steps={STEPS} note={NOTE} onDone={onDone} />;
}
