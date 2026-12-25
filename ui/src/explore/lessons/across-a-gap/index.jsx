import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { BARE, BEST, COIL, PAD, RX, coupling, joined, left, power, received } from "./maths.js";
import { Gap, Pair } from "./Pictures.jsx";

function useGap() {
  const [mm, setMm] = useState(25);
  const v = received(mm);
  const done = v >= 5 && v <= 5.5;
  let say;
  if (done) say = { tone: "good", text: `${v.toFixed(1)} V at ${mm} mm. That is about as far as it goes, and why a thick case can stop a phone charging.` };
  else if (v < 5) say = { tone: "warn", text: `Only ${v.toFixed(1)} V arrives. Most of the field turns back before it reaches the phone.` };
  else say = { tone: "warn", text: `${v.toFixed(1)} V, more than enough. You can lift the phone further.` };
  return {
    say,
    left: { title: "The field between the coils", chart: <Gap mm={mm} /> },
    right: { title: "Voltage in the phone's coil", chart: (
      <LineChart label={`${v.toFixed(1)} volts at ${mm} millimetres`} x={[0, 40]} y={[0, 8]} xLabel="gap (mm)" yLabel="voltage (V)" lines={[{ points: sample(received, 0, 40) }]} marks={[{ y: 5, label: "needed" }]} dots={[{ x: mm, y: v }]} />
    ) },
    controls: <Slider label="Gap" value={mm} min={0} max={40} step={0.5} shown={`${mm} mm`} onChange={setMm} />,
    goal: { text: "The phone needs 5 V. Find the widest gap that still charges it.", done },
    why: [
      ["The share of the field that arrives has a name, the coupling", "k = \\frac{M}{\\sqrt{L_1 L_2}}", `here k = ${coupling(mm).toFixed(2)}. It is never more than 1`],
      ["With equal coils and nothing connected, the voltage is that share", "V_2 = k\\,V_1", `${coupling(mm).toFixed(2)} × ${PAD.volts} V = ${v.toFixed(1)} V. An iron core brings k close to 1, and that is a transformer`],
    ],
  };
}

function useWay() {
  const [k, setK] = useState(0.5);
  const [way, setWay] = useState(1);
  const l = joined(k, way);
  const done = l <= 20;
  let say;
  if (done) say = { tone: "good", text: `${l.toFixed(0)} µH from two coils of ${COIL} µH. Their fields cancel, so together they hardly count. Filters in chargers use this to let the wanted current through.` };
  else if (way > 0) say = { tone: "warn", text: `${l.toFixed(0)} µH, more than the two coils added up. Each one strengthens the other's field.` };
  else say = { tone: "warn", text: `${l.toFixed(0)} µH, less than the two coils added up. They fight, but not completely.` };
  return {
    say,
    left: { title: "The two coils", chart: <Pair k={k} way={way} /> },
    right: { title: "The pair, as one coil", chart: (
      <LineChart label={`${l.toFixed(0)} microhenries`} x={[0, 1]} y={[0, 400]} xLabel="coupling k" yLabel="inductance (µH)" lines={[{ points: [[0, 200], [1, 200 + way * 200]] }, { points: [[0, 200], [1, 200 - way * 200]], tone: "ghost" }]} marks={[{ y: 200, label: "far apart" }]} dots={[{ x: k, y: l }]} />
    ) },
    controls: (
      <>
        <Choice label="Second coil" value={way} options={[[1, "Same way round"], [-1, "Turned round"]]} onChange={setWay} />
        <Slider label="Coupling" value={k} min={0} max={1} step={0.05} shown={k.toFixed(2)} onChange={setK} />
      </>
    ),
    goal: { text: "Make the two coils almost disappear: 20 µH or less.", done },
    why: [
      ["Each coil feels its own field and the other's", "L = L_1 + L_2 \\pm 2M", `${COIL} + ${COIL} ${way > 0 ? "+" : "−"} 2 × ${(k * COIL).toFixed(0)} = ${l.toFixed(0)} µH`],
      ["Dots on a circuit drawing say which way round", "\\text{both currents into a dot} \\Rightarrow +M", "Measure both ways, take the difference and divide by 4, and you have M"],
    ],
  };
}

function useTune() {
  const [nf, setNf] = useState(200);
  const x = left(nf);
  const p = power(x);
  const done = p >= 0.97 * BEST;
  let say;
  if (done) say = { tone: "good", text: `${p.toFixed(1)} W. With no capacitor it would be ${BARE.toFixed(1)} W. The capacitor undoes the coil, and only the phone is left to use the voltage.` };
  else say = { tone: "warn", text: `${p.toFixed(1)} W. ${x > 0 ? "The coil still holds the current back." : "Now the capacitor holds the current back."}` };
  return {
    say,
    left: { title: "Power into the phone", chart: (
      <LineChart label={`${p.toFixed(1)} watts with ${nf} nanofarads`} x={[40, 300]} y={[0, 10]} xTicks={[50, 100, 150, 200, 250, 300]} xLabel="capacitor (nF)" yLabel="power (W)" lines={[{ points: sample((c) => power(left(c)), 40, 300) }]} dots={[{ x: nf, y: p }]} />
    ) },
    right: { title: "What holds the current back", chart: (
      <LineChart label={`${x.toFixed(1)} ohms left over`} x={[40, 300]} y={[-20, 10]} xTicks={[50, 100, 150, 200, 250, 300]} xLabel="capacitor (nF)" yLabel="coil − capacitor (Ω)" lines={[{ points: sample(left, 40, 300), tone: "second" }]} marks={[{ y: 0, label: "they cancel" }]} dots={[{ x: nf, y: x }]} />
    ) },
    controls: <Slider label="Capacitor" value={nf} min={40} max={300} step={2} shown={`${nf} nF`} onChange={setNf} />,
    goal: { text: "Get as much power into the phone as you can.", done },
    why: [
      ["At 150 kHz the coil's own reactance is far bigger than the load", "\\omega L = 9.4\\ \\Omega, \\quad R = 2\\ \\Omega", `left over: ${(RX.w * RX.l).toFixed(1)} − ${(RX.w * RX.l - x).toFixed(1)} = ${x.toFixed(1).replace("-", "−")} Ω`],
      ["The right capacitor cancels it: resonance", "C = \\frac{1}{\\omega^2 L}", "1 ÷ ((2π × 150 000)² × 10 µH) = 113 nF"],
      ["What we left out", "Z_{in} = Z_1 + \\frac{(\\omega M)^2}{Z_2 + Z_L}", "A phone that takes power also loads the pad, which lowers the 4 V a little. Here we held it fixed"],
    ],
  };
}

const STEPS = [
  { id: "gap", tab: "Gap", q: "How far can power jump?", intro: "A coil in the pad makes a changing field. A coil in the phone turns whatever it catches back into voltage.", use: useGap },
  { id: "way", tab: "Direction", q: "Does it matter which way round a coil is?", intro: "Join two equal coils end to end and move them together. Then turn one of them round.", use: useWay },
  { id: "tune", tab: "Tuning", q: "Why is there a capacitor in the phone?", intro: "The coil picks up 4 V, but it also resists the fast current. Try different capacitors.", use: useTune },
];

/** Power across a gap: coupling, the dot convention, and tuning, on a wireless charger. */
export default function AcrossAGap({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
