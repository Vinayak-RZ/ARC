import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { balancedResistor, bridge, maxwell, maxwellReading } from "./maths.js";
import { BridgeDrawing, TwoColumns } from "./BridgeDrawing.jsx";
import { ohm, sayBalance, sayBattery, sayCoil, sayRatio } from "./say.js";
import "./bridge.css";

const MYSTERY = 640;
const BIG = 47000;
const COIL = { r: 50, l: 0.2 };
const F = 400;

function useBalance() {
  const [knob, setKnob] = useState(300);
  const b = bridge({ a: 1000, b: 1000, c: knob, d: MYSTERY, volts: 10 });
  const done = Math.abs(b.gap[0]) < 0.004;
  return {
    say: sayBalance({ gap: b.gap[0], knob }),
    left: { title: "Turn the blue resistor until the needle reads zero", chart: (
      <BridgeDrawing
        label={`Bridge with the knob at ${knob} ohms`}
        supply={{ text: "10 V" }}
        needle={b.gap[0] / 2}
        arms={{ a: { name: "R1", value: "1 kΩ" }, b: { name: "R2", value: "1 kΩ" }, c: { name: "Knob", value: ohm(knob), turned: true }, d: { name: "Mystery", value: done ? ohm(MYSTERY) : "?", mystery: true } }}
      />
    ) },
    right: { title: "What the needle compares", chart: <TwoColumns left={b.left[0]} right={b.right[0]} full={10} /> },
    controls: <Slider label="Knob" value={knob} min={100} max={2000} step={10} shown={ohm(knob)} onChange={setKnob} />,
    goal: { text: "Bring the needle to zero and find the mystery resistor.", done },
    why: [
      ["Balance: each side splits the voltage the same way", "\\frac{R_1}{R_{knob}} = \\frac{R_2}{R_x}", "so the two middles sit at the same voltage"],
      ["This is a Wheatstone bridge", "R_x = \\frac{R_2}{R_1}\\,R_{knob}", `with your knob: ${ohm(balancedResistor({ a: 1000, b: 1000, c: knob }))}`],
    ],
  };
}

function useBattery() {
  const [volts, setVolts] = useState(10);
  const b = bridge({ a: 1000, b: 1000, c: MYSTERY, d: MYSTERY, volts });
  // The direct way: pass the battery through 1 kΩ and the resistor, read the voltage, and assume the battery is still 10 V.
  const v = b.right[0];
  const guess = (1000 * v) / (10 - v);
  return {
    say: sayBattery({ volts, guess, real: MYSTERY }),
    left: { title: "The bridge, already balanced", chart: (
      <BridgeDrawing label={`Balanced bridge with the battery at ${volts} volts`} supply={{ text: `${volts.toFixed(1)} V` }} needle={0} arms={{ a: { name: "R1", value: "1 kΩ" }, b: { name: "R2", value: "1 kΩ" }, c: { name: "Knob", value: ohm(MYSTERY), turned: true }, d: { name: "Found", value: ohm(MYSTERY), mystery: true } }} />
    ) },
    right: { title: "The same resistor from one voltmeter reading", chart: (
      <LineChart
        label={`Direct reading ${Math.round(guess)} ohms, true value 640 ohms`}
        x={[4, 10]} y={[0, 800]} xLabel="battery voltage (V)" yLabel="reading (Ω)"
        lines={[{ points: Array.from({ length: 61 }, (_, i) => { const e = 4 + i / 10; const u = (e * MYSTERY) / (1000 + MYSTERY); return [e, (1000 * u) / (10 - u)]; }), tone: "second" }]}
        marks={[{ y: MYSTERY, label: Math.abs(guess - MYSTERY) > 90 ? "true value" : "" }]}
        dots={[{ x: volts, y: guess, tone: "second", label: Math.abs(guess - MYSTERY) < 1 ? `${ohm(guess)}, the true value` : ohm(guess) }]}
      />
    ) },
    controls: <Slider label="Battery" value={volts} min={4} max={10} step={0.1} shown={`${volts.toFixed(1)} V`} onChange={setVolts} />,
    goal: { text: "Let the battery fall to half. See which method still tells the truth.", done: volts <= 5 },
    why: [
      ["The battery cancels", "V_{gap} = V\\left(\\frac{R_{knob}}{R_1+R_{knob}} - \\frac{R_x}{R_2+R_x}\\right)", "if the bracket is zero, V does not matter"],
      ["This is called a null method", "V_{gap} = 0", "it needs a sensitive needle, not an accurate one"],
    ],
  };
}

function useRatio() {
  const [ratio, setRatio] = useState(1);
  const [knob, setKnob] = useState(800);
  const r1 = 1000;
  const b = bridge({ a: r1, b: r1 * ratio, c: knob, d: BIG, volts: 10 });
  const done = Math.abs(b.gap[0]) < 0.004;
  return {
    say: sayRatio({ ratio, knob, max: 2000, gap: b.gap[0], value: ratio * knob }),
    left: { title: "The knob only reaches 2 kΩ", chart: (
      <BridgeDrawing label={`Bridge with ratio ${ratio} and the knob at ${knob} ohms`} supply={{ text: "10 V" }} needle={b.gap[0] / 2} arms={{ a: { name: "R1", value: "1 kΩ" }, b: { name: "R2", value: ohm(r1 * ratio), turned: true }, c: { name: "Knob", value: ohm(knob), turned: true }, d: { name: "Mystery", value: done ? ohm(BIG) : "?", mystery: true } }} />
    ) },
    right: { title: "What the needle compares", chart: <TwoColumns left={b.left[0]} right={b.right[0]} full={10} /> },
    controls: (
      <>
        <Choice label="Ratio" value={ratio} options={[[1, "×1"], [10, "×10"], [100, "×100"]]} onChange={setRatio} />
        <Slider label="Knob" value={knob} min={100} max={2000} step={10} shown={ohm(knob)} onChange={setKnob} />
      </>
    ),
    goal: { text: "Find the mystery resistor. It is far bigger than the knob can go.", done },
    why: [
      ["The ratio arms multiply the knob", "R_x = \\frac{R_2}{R_1}\\,R_{knob}", `here ${ratio} × ${ohm(knob)} = ${ohm(ratio * knob)}`],
      ["Limits", "\\frac{R_2}{R_1} = 1,\\ 10,\\ 100", "very small resistors need a Kelvin bridge, because the leads start to count"],
    ],
  };
}

function useCoil() {
  const [r1, setR1] = useState(3000);
  const [uf, setUf] = useState(1.4);
  const arms = { r1, c1: uf * 1e-6, r2: 500, r3: 500 };
  const out = maxwell({ ...arms, coil: COIL, f: F, volts: 5 });
  const read = maxwellReading(arms);
  const floor = 0.002;
  const done = out.size < floor;
  const trail = Array.from({ length: 60 }, (_, i) => maxwell({ ...arms, c1: (0.1 + (i * 1.9) / 59) * 1e-6, coil: COIL, f: F, volts: 5 }).gap);
  return {
    say: sayCoil({ dr: read.r / COIL.r - 1, dl: read.l / COIL.l - 1, size: out.size, floor }),
    left: { title: "A coil resists, and it also delays", chart: (
      <BridgeDrawing label={`Maxwell bridge, detector ${out.size.toFixed(2)} volts`} supply={{ text: "5 V, 400 Hz", ac: true }} needle={Math.min(1, out.size)} arms={{ a: { name: "R1 with C1", value: `${ohm(r1)}, ${uf.toFixed(2)} µF`, turned: true }, b: { name: "R2", value: "500 Ω" }, c: { name: "R3", value: "500 Ω" }, d: { name: "Coil", value: done ? "50 Ω, 0.2 H" : "?", mystery: true } }} />
    ) },
    right: { title: "The leftover signal: bring the dot to the centre", chart: (
      <LineChart
        label={`Leftover signal ${out.gap[0].toFixed(2)} in step and ${out.gap[1].toFixed(2)} out of step`}
        x={[-2, 2]} y={[-2, 2]} xLabel="in step with the supply (V)" yLabel="out of step (V)"
        lines={[{ points: trail, tone: "ghost" }]}
        marks={[{ x: 0 }, { y: 0 }]}
        dots={[{ x: out.gap[0], y: out.gap[1], tone: done ? "good" : "bad" }]}
      />
    ) },
    controls: (
      <>
        <Slider label="R1" value={r1} min={1000} max={9000} step={100} shown={ohm(r1)} onChange={setR1} />
        <Slider label="C1" value={uf} min={0.1} max={2} step={0.05} shown={`${uf.toFixed(2)} µF`} onChange={setUf} />
      </>
    ),
    goal: { text: "Bring the dot to the centre. You will need both knobs.", done },
    why: [
      ["Resistance comes from one knob", "R_x = \\frac{R_2R_3}{R_1}", `now ${read.r.toFixed(1)} Ω`],
      ["Inductance comes from the other", "L_x = R_2R_3C_1", `now ${read.l.toFixed(3)} H. This is a Maxwell bridge, and the frequency drops out`],
    ],
  };
}

const STEPS = [
  { id: "balance", tab: "Balance", q: "How can zero tell you a value?", intro: "One resistor is unknown. Two paths split the same battery, and the needle shows which side is higher.", use: useBalance },
  { id: "battery", tab: "Flat battery", q: "What if the battery runs down?", intro: "A single voltmeter reading trusts the battery to be exactly 10 V. The bridge does not.", use: useBattery },
  { id: "ratio", tab: "Big values", q: "What if the resistor is huge?", intro: "Changing the upper two resistors makes the same knob cover a much bigger range.", use: useRatio },
  { id: "coil", tab: "Coils", q: "What if it is a coil?", intro: "On AC a coil changes both the size and the timing of the signal. The needle rests only when both are matched.", use: useCoil },
];

/** Balancing a bridge: null methods from one resistor to a coil. */
export default function BridgeBalance({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
