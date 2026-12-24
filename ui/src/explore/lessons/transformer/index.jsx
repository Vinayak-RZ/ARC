import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { Coils } from "./Coils.jsx";
import { AMP, bestLoad, copper, coreAmps, CORE, efficiency, flux, matched, UNIT } from "./maths.js";

const TAU = 2 * Math.PI;

function useMatch() {
  const [r, setR] = useState(2);
  const m = matched(r);
  const share = m.watts / m.best;
  const done = share > 0.95;
  let say;
  if (done) say = { tone: "good", text: `Loud. Through the transformer the 8 Ω speaker feels like ${Math.round(m.seen)} Ω, which suits this amplifier.` };
  else if (m.seen < AMP.ohms) say = { tone: "warn", text: `Only ${Math.round(share * 100)}% of the power it could get. To the amplifier the speaker looks like ${Math.round(m.seen)} Ω, almost a short circuit.` };
  else say = { tone: "warn", text: `Too far: ${Math.round(share * 100)}%. The speaker now looks like ${Math.round(m.seen)} Ω, so hardly any current flows.` };
  return {
    say,
    left: { title: "The transformer", chart: <Coils ratio={r} left={["amplifier", `feels ${Math.round(m.seen)} Ω`]} right={["speaker, 8 Ω", `${m.vOut.toFixed(2)} V`, `${(m.iOut * 1000).toFixed(0)} mA`]} /> },
    right: { title: "Power into the speaker", chart: (
      <LineChart label={`${Math.round(share * 100)} percent of the most possible`} x={[1, 30]} y={[0, 110]} xTicks={[1, 5, 10, 15, 20, 25, 30]} xLabel="turns on the left for each on the right" yLabel="% of the most possible" lines={[{ points: sample((k) => (100 * matched(k).watts) / m.best, 1, 30, 300) }]} dots={[{ x: r, y: share * 100, tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Turns ratio" value={r} min={1} max={30} step={0.5} shown={`${r} to 1`} onChange={setR} />,
    goal: { text: "Get more than 95% of the power into the speaker.", done },
    why: [
      ["More turns, more volts, fewer amps", "\\frac{V_1}{V_2} = \\frac{N_1}{N_2} = \\frac{I_2}{I_1} = a", "the power in equals the power out"],
      ["So a resistance looks a² times bigger", "R' = a^2 R", `${r}² × 8 Ω = ${Math.round(m.seen)} Ω`],
    ],
  };
}

function useFull() {
  const [hz, setHz] = useState("60");
  const [v, setV] = useState(230);
  const f = Number(hz);
  const b = flux(v, f);
  const peak = coreAmps(b);
  const safe = b <= 1.55;
  const done = f === 50 && safe && b >= 1.4;
  let say;
  if (!safe) say = { tone: "bad", text: `The iron is full. The current jumps to ${peak.toFixed(1)} A at every peak, ${Math.round(peak / coreAmps(CORE.rated))} times normal, with nothing even connected. It will burn.` };
  else if (done) say = { tone: "good", text: "Safe again. At 50 Hz each push lasts longer, so it has to be gentler." };
  else if (f === 60) say = { tone: "good", text: "Built in America for 60 Hz, it is happy here. Now take it to India and plug it into 50 Hz." };
  else say = { tone: "warn", text: "Safe, but you could give it more voltage than this." };
  const tone = safe ? "good" : "bad";
  return {
    say,
    left: { title: "Magnetism in the iron", chart: (
      <LineChart label={`Peaks at ${b.toFixed(2)} tesla`} x={[0, 40]} y={[-2.2, 2.2]} yTicks={[-2, -1, 0, 1, 2]} xLabel="time (ms)" yLabel="tesla" lines={[{ points: sample((t) => b * Math.sin((TAU * f * t) / 1000), 0, 40, 300), tone }]} marks={[{ y: 1.55, label: "the iron is full" }, { y: -1.55 }]} />
    ) },
    right: { title: "Current it draws, with no load", chart: (
      <LineChart label={`Peaks at ${peak.toFixed(1)} amps`} x={[0, 40]} y={[-1.5, 1.5]} yTicks={[-1, 0, 1]} xLabel="time (ms)" yLabel="amps" lines={[{ points: sample((t) => coreAmps(b * Math.sin((TAU * f * t) / 1000)), 0, 40, 400), tone }]} />
    ) },
    controls: (
      <>
        <Choice label="Mains" value={hz} options={[["60", "60 Hz, America"], ["50", "50 Hz, India"]]} onChange={setHz} />
        <Slider label="Voltage" value={v} min={120} max={240} step={2} shown={`${v} V`} onChange={setV} />
      </>
    ),
    goal: { text: "Run it on 50 Hz with as much voltage as is safe.", done },
    why: [
      ["The voltage decides the magnetism, not the load", "V = 4.44\\,f N \\phi_m", `volts ÷ hertz = ${(v / f).toFixed(2)}. It was built for ${(CORE.volts / CORE.hz).toFixed(2)}`],
      ["Full iron barely magnetises any further", "\\phi_m = \\frac{V}{4.44\\,f N}", "so the coil acts more and more like plain wire"],
    ],
  };
}

function useLosses() {
  const [pc, setPc] = useState(100);
  const x = pc / 100;
  const eta = efficiency(x);
  const done = Math.abs(x - bestLoad()) <= 0.03;
  const cu = Math.round(copper(x));
  return {
    say: done
      ? { tone: "good", text: `${(eta * 100).toFixed(2)}%, the best it can do. Both losses are about the same, ${UNIT.core} W each.` }
      : x > bestLoad()
        ? { tone: "warn", text: `${(eta * 100).toFixed(2)}%. The wires waste ${cu} W and the iron only ${UNIT.core} W. Ease off a little.` }
        : { tone: "warn", text: `${(eta * 100).toFixed(2)}%. The iron wastes ${UNIT.core} W all day, even now that the wires waste only ${cu} W.` },
    left: { title: "Where the heat comes from", chart: (
      <LineChart label={`Wires ${cu} watts, iron ${UNIT.core} watts`} x={[0, 120]} y={[0, 2400]} xTicks={[0, 25, 50, 75, 100]} xLabel="load (% of full)" yLabel="watts lost" lines={[{ points: [[0, UNIT.core], [120, UNIT.core]], tone: "second" }, { points: sample((p) => copper(p / 100), 0, 120) }]} dots={[{ x: pc, y: UNIT.core, tone: "second", label: "iron" }, { x: pc, y: copper(x), tone: "good", label: done ? "" : "wires" }]} />
    ) },
    right: { title: "Efficiency", chart: (
      <LineChart label={`${(eta * 100).toFixed(2)} percent`} x={[0, 120]} y={[94, 99]} xTicks={[0, 25, 50, 75, 100]} yTicks={[94, 95, 96, 97, 98, 99]} xLabel="load (% of full)" yLabel="% of the power that gets through" lines={[{ points: sample((p) => 100 * efficiency(p / 100), 6.6, 120, 300) }]} dots={[{ x: pc, y: eta * 100, tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Load" value={pc} min={8} max={120} step={1} shown={`${pc}%`} onChange={setPc} />,
    goal: { text: "Find the load where it wastes the smallest share.", done },
    why: [
      ["Wire loss grows with the square of the load", "P_{cu} = x^2 P_{cu,full}", `${x.toFixed(2)}² × ${UNIT.copper} = ${cu} W`],
      ["The best point is where both losses match", "x = \\sqrt{\\frac{P_{core}}{P_{cu,full}}}", `√(${UNIT.core} ÷ ${UNIT.copper}) = ${bestLoad()}`],
    ],
  };
}

const STEPS = [
  { id: "match", tab: "Turns", q: "What does the number of turns change?", intro: "This amplifier works best into 800 Ω. The speaker is only 8 Ω. Put a transformer between them.", use: useMatch },
  { id: "full", tab: "Iron", q: "Why can't you plug it in anywhere?", intro: "Iron can only be magnetised so far. Watch what happens when it is full.", use: useFull },
  { id: "losses", tab: "Losses", q: "When is it at its best?", intro: "The iron wastes power whenever it is switched on. The wires waste more the harder it works.", use: useLosses },
];

/** Two coils and some iron: turns ratio and matching, core saturation, and efficiency. */
export default function Transformer({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
