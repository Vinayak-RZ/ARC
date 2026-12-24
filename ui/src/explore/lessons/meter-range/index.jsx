import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { loaded, multiplier, shunt, split } from "./maths.js";
import { LoadDrawing, SeriesDrawing, ShuntDrawing } from "./MeterDrawing.jsx";
import "./meter.css";

const METER = { im: 0.001, rm: 100 };
const resist = (ohms) => (ohms >= 1e6 ? `${+(ohms / 1e6).toFixed(1)} MΩ` : `${Math.round(ohms / 1e3)} kΩ`);

function sayFull(share, high, low) {
  if (Math.abs(share - 1) <= 0.02) return { tone: "good", text: "The needle sits exactly at full scale, and the meter is safe." };
  if (share > 1) return { tone: "bad", text: `The meter gets ${share < 10 ? share.toFixed(1) : Math.round(share)} times what it can take. ${high}` };
  return { tone: "warn", text: `The needle stops at ${Math.round(share * 100)}% of its scale. ${low}` };
}

function useShunt() {
  const [rs, setRs] = useState(5);
  const total = 0.1;
  const s = split({ rm: METER.rm, rs, total });
  const share = s.meter / METER.im;
  return {
    say: sayFull(share, "Make the side path easier.", "Too much goes around it now."),
    left: { title: "A side path carries the rest", chart: <ShuntDrawing share={share} meterMa={s.meter * 1e3} shuntMa={s.shunt * 1e3} totalMa={100} rs={rs} /> },
    right: { title: "Current through the meter", chart: (
      <LineChart label={`Meter current ${(s.meter * 1e3).toFixed(2)} milliamps`} x={[0.2, 6]} y={[0, 6]} xLabel="shunt resistance (Ω)" yLabel="meter current (mA)" bands={[]} lines={[{ points: sample((r) => split({ rm: METER.rm, rs: r, total }).meter * 1e3, 0.2, 6) }]} marks={[{ y: 1, label: "meter's limit" }]} dots={[{ x: rs, y: s.meter * 1e3, tone: share > 1.02 ? "bad" : "good" }]} />
    ) },
    controls: <Slider label="Shunt" value={rs} min={0.2} max={6} step={0.01} shown={`${rs.toFixed(2)} Ω`} onChange={setRs} />,
    goal: { text: "This meter can take 1 mA. Make it read full scale at 100 mA.", done: Math.abs(share - 1) <= 0.02 },
    why: [
      ["Both paths have the same voltage", "I_m R_m = (I - I_m) R_{sh}", "1 mA × 100 Ω = 0.1 V across both"],
      ["So the shunt is", "R_{sh} = \\frac{I_m R_m}{I - I_m}", `0.1 V ÷ 99 mA = ${shunt({ ...METER, total }).toFixed(3)} Ω`],
    ],
  };
}

function useSeries() {
  const [rk, setRk] = useState(2);
  const share = 10 / (rk * 1e3 + METER.rm) / METER.im;
  return {
    say: sayFull(share, "Put more resistance in the way.", "There is too much resistance in the way."),
    left: { title: "A resistor in line holds the current back", chart: <SeriesDrawing share={share} volts={10} rk={rk} /> },
    right: { title: "Current through the meter", chart: (
      <LineChart label={`Meter current ${share.toFixed(2)} milliamps`} x={[1, 16]} y={[0, 6]} xLabel="resistor in line (kΩ)" yLabel="meter current (mA)" lines={[{ points: sample((k) => 10 / (k + 0.1), 1, 16) }]} marks={[{ y: 1, label: "meter's limit" }]} dots={[{ x: rk, y: share, tone: share > 1.02 ? "bad" : "good" }]} />
    ) },
    controls: <Slider label="In line" value={rk} min={1} max={16} step={0.1} shown={`${rk.toFixed(1)} kΩ`} onChange={setRk} />,
    goal: { text: "Now make the same meter read full scale at 10 V.", done: Math.abs(share - 1) <= 0.02 },
    why: [
      ["At full scale the whole path takes 1 mA", "V = I_m (R_s + R_m)", "10 V ÷ 1 mA = 10 kΩ in all"],
      ["So the resistor, called a multiplier, is", "R_s = \\frac{V}{I_m} - R_m", `10 000 − 100 = ${multiplier({ ...METER, volts: 10 })} Ω`],
    ],
  };
}

function useLoading() {
  const [k, setK] = useState(Math.log10(200e3));
  const rv = 10 ** k;
  const v = loaded({ volts: 10, r: 100e3, rv });
  const err = (1 - v.read / v.real) * 100;
  return {
    say: err < 1
      ? { tone: "good", text: `It reads ${v.read.toFixed(2)} V. The meter takes so little current that the circuit barely notices.` }
      : { tone: err > 10 ? "bad" : "warn", text: `It reads ${v.read.toFixed(2)} V, but the point sat at 5 V before you touched it. The meter itself pulled it down by ${Math.round(err)}%.` },
    left: { title: "The voltmeter becomes part of the circuit", chart: <LoadDrawing read={v.read} real={v.real} rv={resist(rv)} /> },
    right: { title: "What it reads, against how good it is", chart: (
      <LineChart label={`Reading ${v.read.toFixed(2)} volts`} x={[4, 7]} y={[0, 6]} xTicks={[4, 5, 6, 7]} fmtX={(e) => ["10 kΩ", "100 kΩ", "1 MΩ", "10 MΩ"][e - 4]} xLabel="voltmeter resistance" yLabel="reading (V)" lines={[{ points: sample((e) => loaded({ volts: 10, r: 100e3, rv: 10 ** e }).read, 4, 7) }]} marks={[{ y: 5, label: "true voltage" }]} dots={[{ x: k, y: v.read, tone: err < 1 ? "good" : "bad" }]} />
    ) },
    controls: <Slider label="Meter" value={k} min={4} max={7} step={0.01} shown={resist(rv)} onChange={setK} />,
    goal: { text: "Find a voltmeter good enough to be within 1%.", done: err < 1 },
    why: [
      ["The meter sits in parallel with the lower resistor", "R' = \\frac{R\\,R_v}{R + R_v}", `now ${resist((100e3 * rv) / (100e3 + rv))} instead of 100 kΩ`],
      ["This is called loading", "V_{read} = V\\,\\frac{R'}{R + R'}", "a digital multimeter is usually about 10 MΩ"],
    ],
  };
}

const STEPS = [
  { id: "shunt", tab: "More current", q: "How can it measure more current?", intro: "The meter alone burns out above 1 mA. Give most of the current another way round.", use: useShunt },
  { id: "series", tab: "More voltage", q: "How can it measure voltage?", intro: "It only ever feels current. A resistor in line turns a voltage into the right small current.", use: useSeries },
  { id: "loading", tab: "Honest reading", q: "Does measuring change the answer?", intro: "A voltmeter needs a little current to work, and it takes it from the circuit you are measuring.", use: useLoading },
];

/** Making a meter read more: shunt, multiplier and loading. */
export default function MeterRange({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
