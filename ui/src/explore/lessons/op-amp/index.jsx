import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { chain, inverting } from "./maths.js";
import { SeeSaw } from "./SeeSaw.jsx";

const VIN = 0.5;
const minus = (s) => String(s).replace("-", "−");
const count = (n) => (n >= 1e6 ? `${+(n / 1e6).toPrecision(2)} M` : n >= 1e3 ? `${+(n / 1e3).toPrecision(2)} k` : String(Math.round(n)));

function useSeeSaw() {
  const [rf, setRf] = useState(3);
  const a = inverting({ vin: VIN, rin: 1, rf });
  const done = Math.abs(a.out + 4) < 0.05;
  let say;
  if (a.clipped) say = { tone: "bad", text: "It has hit the supply and can go no lower. The pivot gets dragged off zero, and the amplifier stops following." };
  else if (done) say = { tone: "good", text: "An arm 8 times longer moves 8 times as far, the other way. Only the two resistors decided that." };
  else say = { tone: "warn", text: `The feedback arm is ${rf} times longer, so the output moves ${rf} times as far, upside down: ${minus(a.out.toFixed(1))} V.` };
  return {
    say,
    left: { title: "The chip holds the pivot at 0 V", chart: <SeeSaw vin={VIN} out={a.out} minus={a.minus} rin={1} rf={rf} clipped={a.clipped} /> },
    right: { title: "Output for each input", chart: (
      <LineChart label={`Gain ${minus(a.ideal)}`} x={[-1, 1]} y={[-15, 15]} xTicks={[-1, -0.5, 0, 0.5, 1]} yTicks={[-12, -6, 0, 6, 12]} xLabel="input (V)" yLabel="output (V)" lines={[{ points: sample((v) => inverting({ vin: v, rin: 1, rf }).out, -1, 1, 400), tone: a.clipped ? "second" : "good" }]} dots={[{ x: VIN, y: a.out, tone: a.clipped ? "bad" : done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Feedback" value={rf} min={1} max={30} step={0.5} shown={`${rf} kΩ`} onChange={setRf} />,
    goal: { text: "Turn 0.5 V into −4 V.", done },
    why: [
      ["The chip does whatever it takes to keep both inputs equal", "V_- = V_+ = 0", "this is the virtual short, and no current enters the input"],
      ["So the same current passes both resistors", "\\frac{V_{out}}{V_{in}} = -\\frac{R_f}{R_{in}}", `−${rf} kΩ ÷ 1 kΩ = −${rf}`],
    ],
  };
}

function useGain() {
  const [k, setK] = useState(Math.log10(30));
  const open = 10 ** k;
  const of = (e) => -inverting({ vin: VIN, rin: 1, rf: 10, open: 10 ** e }).gain;
  const got = of(k);
  const miss = (1 - got / 10) * 100;
  const done = miss < 0.1;
  return {
    say: done
      ? { tone: "good", text: `It gives ×${got.toFixed(2)}. Swap in a chip with twice the gain and nothing changes, so cheap and uneven chips make precise amplifiers.` }
      : { tone: "warn", text: `The resistors ask for ×10, and it gives ×${got.toFixed(2)}. With a weak chip, the pivot is not held firmly at zero.` },
    left: { title: "What you get, when the resistors ask for ×10", chart: (
      <LineChart label={`Gain ${got.toFixed(2)}`} x={[1, 6]} y={[0, 12]} xTicks={[1, 2, 3, 4, 5, 6]} fmtX={(e) => count(10 ** e)} xLabel="the chip's own gain" yLabel="gain you get" lines={[{ points: sample(of, 1, 6) }]} marks={[{ y: 10, label: "asked for" }]} dots={[{ x: k, y: got, tone: done ? "good" : "second" }]} />
    ) },
    right: { title: "How far the pivot sits from 0 V", chart: (
      <LineChart label="Error voltage at the minus input" x={[1, 6]} y={[0, 0.3]} xTicks={[1, 2, 3, 4, 5, 6]} fmtX={(e) => count(10 ** e)} xLabel="the chip's own gain" yLabel="minus input (V)" lines={[{ points: sample((e) => inverting({ vin: VIN, rin: 1, rf: 10, open: 10 ** e }).minus, 1, 6), tone: "second" }]} dots={[{ x: k, y: inverting({ vin: VIN, rin: 1, rf: 10, open }).minus, tone: "second" }]} />
    ) },
    controls: <Slider label="Chip gain" value={k} min={1} max={6} step={0.02} shown={count(open)} onChange={setK} />,
    goal: { text: "Get within 0.1% of ×10.", done },
    why: [
      ["The chip only sees the small difference", "V_{out} = -A\\,V_-", `${count(open)} × ${(inverting({ vin: VIN, rin: 1, rf: 10, open }).minus * 1000).toPrecision(2)} mV makes the output`],
      ["Feedback shrinks its effect", "G = \\frac{-R_f/R_{in}}{1 + (1 + R_f/R_{in})/A}", `${miss.toFixed(2)}% short. A real op-amp has A near 100 000 or more`],
    ],
  };
}

function useSpeed() {
  const [stages, setStages] = useState("1");
  const [k, setK] = useState(Math.log10(2e4));
  const n = Number(stages);
  const f = 10 ** k;
  const of = (s) => (e) => chain({ total: 100, stages: s, gbw: 1e6 }, 10 ** e);
  const got = of(n)(k);
  const done = f >= 19900 && got > 95;
  const hz = (e) => `${count(10 ** e)}Hz`;
  let say;
  if (done) say = { tone: "good", text: `×${got.toFixed(0)}. Each stage only has to manage ×${(100 ** (1 / n)).toFixed(n === 2 ? 0 : 1)}, which leaves it speed to spare.` };
  else if (got > 95) say = { tone: "warn", text: `×${got.toFixed(0)} at ${hz(k)}, which is slow enough for one stage. The task is 20 kHz.` };
  else say = { tone: "warn", text: `You asked for ×100, and at ${hz(k)} you get ×${got.toFixed(0)}. The more gain one chip gives, the sooner it runs out of speed.` };
  return {
    say,
    left: { title: "Gain at each frequency", chart: (
      <LineChart label={`Gain ${got.toFixed(0)} at ${hz(k)}`} x={[3, 6]} y={[0, 120]} xTicks={[3, 4, 5, 6]} fmtX={hz} xLabel="frequency" yLabel="gain" lines={[{ points: sample(of(1), 3, 6), tone: n === 1 ? "good" : "ghost" }, ...(n > 1 ? [{ points: sample(of(n), 3, 6) }] : [])]} marks={[{ y: 100, label: "asked for" }]} dots={[{ x: k, y: got, tone: done ? "good" : "second" }]} />
    ) },
    right: { title: "What comes out, for 10 mV in", chart: (
      <LineChart label={`Output ${(got / 100).toFixed(2)} volts`} x={[0, 2]} y={[-1.3, 1.3]} yTicks={[-1, 0, 1]} xLabel="cycles" yLabel="output (V)" lines={[{ points: sample((t) => Math.sin(2 * Math.PI * t), 0, 2), tone: "ghost" }, { points: sample((t) => (got / 100) * Math.sin(2 * Math.PI * t - n * Math.atan((f * 100 ** (1 / n)) / 1e6)), 0, 2), tone: done ? "good" : "second" }]} />
    ) },
    controls: (
      <>
        <Choice label="Stages" value={stages} options={[["1", "One, ×100"], ["2", "Two, ×10 each"], ["3", "Three, ×4.6 each"]]} onChange={setStages} />
        <Slider label="Signal" value={k} min={3} max={6} step={0.01} shown={hz(k)} onChange={setK} />
      </>
    ),
    goal: { text: "Amplify a 20 kHz signal 100 times and lose less than 5%.", done },
    why: [
      ["Gain times bandwidth is fixed for a chip", "f_{-3\\,dB} = \\frac{GBW}{G}", `1 MHz ÷ ${(100 ** (1 / n)).toFixed(1)} = ${count(1e6 / 100 ** (1 / n))}Hz for each stage`],
      ["Stages multiply, so each can be gentle", "G = G_1 G_2 \\dots", `${n} stage${n > 1 ? "s" : ""} of ×${(100 ** (1 / n)).toFixed(1)} make ×100`],
    ],
  };
}

const STEPS = [
  { id: "seesaw", tab: "See-saw", q: "What do the two resistors do?", intro: "Picture them as the arms of a see-saw. The op-amp pushes its output wherever it must to hold the pivot at zero.", use: useSeeSaw },
  { id: "gain", tab: "The chip", q: "Does the chip itself matter?", intro: "Chips of the same type vary a lot in their own gain. Change it, and leave the resistors alone.", use: useGain },
  { id: "speed", tab: "Speed", q: "Why does it get weak at high frequency?", intro: "This chip can trade gain for speed, but the product of the two never changes.", use: useSpeed },
];

/** The op-amp see-saw: feedback, open-loop gain and gain-bandwidth. */
export default function OpAmp({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
