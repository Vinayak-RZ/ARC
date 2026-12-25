import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { Bridge, LoadCurrent, OneThyristor, OutputWave } from "./charts.jsx";
import { bridgeAverage, bridgeOut, currentStops, halfWaveAverage, loadCurrent, pieces, supply, thyristorState } from "./maths.js";
import { sayBridge, sayCoil, sayReverse, sayWait } from "./say.js";

const R = 10; // ohm
const AMPS = 10; // steady current in the last step
const none = () => 0;
const tidy = (v) => v.toFixed(1).replace("-", "−");

const FireAt = ({ a, setA, max }) => <Slider label="Fire at" value={a} min={0} max={max} step={1} shown={`${a}°`} onChange={setA} />;

function useWait() {
  const [a, setA] = useState(60);
  const [at, setAt] = useState(35);
  const avg = halfWaveAverage(a);
  const max = halfWaveAverage(0);
  const on = a < 180;
  const state = thyristorState(at, a);
  return {
    say: sayWait({ a, avg, max }),
    left: {
      title: "Drag the dot through the cycle",
      chart: <OutputWave out={[[0, a, none], [a, 180, supply], [180, 360, none]]} average={avg} fires={[a]} at={at} value={state === "on" ? supply(at) : 0} onMove={setAt} rows={[{ name: "on", spans: on ? [[a, 180]] : [] }]} />,
    },
    right: { title: `At ${Math.round(at)}° in the circuit`, chart: <OneThyristor state={state} /> },
    controls: <FireAt a={a} setA={setA} max={180} />,
    goal: { text: "Fire late enough to halve the average voltage.", done: Math.abs(avg / max - 0.5) < 0.02 },
    why: [
      ["Average of one slice of the sine", "V_o = \\frac{V_m}{2\\pi}(1+\\cos\\alpha)", `${tidy(avg)} V, with Vₘ = 230 × √2 = 325 V`],
      ["Firing angle", "\\alpha = \\omega t_{\\text{fire}}", `${a}° is ${(a / 18).toFixed(1)} ms of delay at 50 Hz`],
    ],
  };
}

function useCoil() {
  const [a, setA] = useState(60);
  const [mH, setMH] = useState(20);
  const stop = currentStops(a, R, mH / 1000);
  const avg = halfWaveAverage(a, stop);
  const say = sayCoil({ L: mH, stop, avg, plain: halfWaveAverage(a) });
  return {
    say,
    left: { title: "Output voltage", chart: <OutputWave out={[[0, a, none], [a, stop, supply], [stop, 360, none]]} average={avg} fires={[a]} rows={[{ name: "on", spans: [[a, stop]] }]} /> },
    right: { title: "Load current", chart: <LoadCurrent points={pieces([[0, a, none], [a, stop, (d) => loadCurrent(d, a, R, mH / 1000)], [stop, 360, none]])} stop={stop} /> },
    controls: (
      <>
        <Slider label="Inductance" value={mH} min={0} max={100} step={1} shown={`${mH} mH`} onChange={setMH} />
        <FireAt a={a} setA={setA} max={150} />
      </>
    ),
    goal: { text: "Keep the current flowing past 240°, well after the supply has reversed.", done: stop > 240 },
    why: [
      ["When the current stops", "\\sin(\\beta-\\varphi) = \\sin(\\alpha-\\varphi)\\,e^{-(\\beta-\\alpha)/\\tan\\varphi}", `β = ${stop.toFixed(0)}°, the extinction angle, for a ${R} Ω load`],
      ["Average with the negative part", "V_o = \\frac{V_m}{2\\pi}(\\cos\\alpha-\\cos\\beta)", `${tidy(avg)} V. An ideal inductor averages zero volts itself, so all of this is across the resistor`],
    ],
  };
}

const bridgeRows = (a) => [
  { name: "T1 T2", spans: [[a, Math.min(360, a + 180)]] },
  { name: "T3 T4", spans: [[0, a], [a + 180, 360]].filter(([p, q]) => q > p) },
];
const bridgeWave = (a) => [[0, a, (d) => -supply(d)], [a, a + 180, supply], [a + 180, 360, (d) => -supply(d)]];

function useBridge() {
  const [a, setA] = useState(30);
  const [at, setAt] = useState(100);
  const avg = bridgeAverage(a);
  return {
    say: sayBridge({ a, avg }),
    left: { title: "Drag the dot to see who conducts", chart: <OutputWave out={bridgeWave(a)} average={avg} fires={[a, a + 180]} at={at} value={bridgeOut(at, a)} onMove={setAt} rows={bridgeRows(a)} /> },
    right: { title: "Where the current goes", chart: <Bridge at={at} a={a} /> },
    controls: <FireAt a={a} setA={setA} max={90} />,
    goal: { text: "Halve the average again. The angle is not the same as with one thyristor.", done: Math.abs(avg / bridgeAverage(0) - 0.5) < 0.02 },
    why: [
      ["Average of the full converter", "V_o = \\frac{2V_m}{\\pi}\\cos\\alpha", `${tidy(avg)} V. This needs a load current that never stops`],
      ["Why the old pair carries on", "v_L = L\\,\\frac{di}{dt}", "the inductor holds the current up, and a thyristor stays on while current flows"],
    ],
  };
}

function useReverse() {
  const [a, setA] = useState(70);
  const [at, setAt] = useState(150);
  const avg = bridgeAverage(a);
  const watts = avg * AMPS;
  const way = Math.abs(watts) < 50 ? "No power either way, on average" : watts > 0 ? "Power: mains → machine" : "Power: machine → mains";
  return {
    say: sayReverse({ avg, watts }),
    left: { title: "Output voltage", chart: <OutputWave out={bridgeWave(a)} average={avg} fires={[a, a + 180]} at={at} value={bridgeOut(at, a)} onMove={setAt} rows={bridgeRows(a)} /> },
    right: { title: `A DC machine as the load, held at ${AMPS} A`, chart: <Bridge at={at} a={a} machine={way} /> },
    controls: <FireAt a={a} setA={setA} max={160} />,
    goal: { text: "Send at least 1 kW back to the mains.", done: watts <= -1000 },
    why: [
      ["Power at the DC side", "P = V_o I_o", `${tidy(avg)} V × ${AMPS} A = ${(watts / 1000).toFixed(2).replace("-", "−")} kW. This is called inversion`],
      ["What the machine must do", "E = V_o - I_o R", "its own voltage must reverse to keep the current flowing. Here its resistance and the thyristor drops are left out. Real converters stop near 150°, so each thyristor has time to turn off"],
    ],
  };
}

const STEPS = [
  { id: "wait", tab: "Wait to fire", q: "What does a thyristor wait for?", intro: "A thyristor is a diode with a gate. It blocks until you send it a short pulse, then stays on until its current stops. The grey curve is the supply, and the shaded part is what reaches the load.", use: useWait },
  { id: "coil", tab: "Add an inductor", q: "What if the load has an inductor?", intro: "Motors and filters have inductance, and an inductor resists any change in current. So the current cannot stop when the voltage does.", use: useCoil },
  { id: "bridge", tab: "Four thyristors", q: "How do I use both halves of the supply?", intro: "Four thyristors work in pairs, one pair for each half of the cycle. The load now has a large inductor, so its current never stops.", use: useBridge },
  { id: "reverse", tab: "Send it back", q: "Can power flow back to the mains?", intro: "The load is now a DC machine, which can run as a motor or a generator. Keep moving the firing past 90° and watch the average.", use: useReverse },
];

const NOTE = "These numbers are worked out in your browser and are unchecked. They assume ideal thyristors and a supply with no inductance of its own.";

/** Controlled rectifiers: firing delay, an inductive load, the full converter and inversion. */
export default function FiringAngle({ onDone }) {
  return <Lesson steps={STEPS} note={NOTE} onDone={onDone} />;
}
