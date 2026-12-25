import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { CAR, MOTOR, READINGS, circuit, closed, drop, miss, mismatch, pull, settle, slower, speed, straight } from "./maths.js";
import { Block, Loop, Swing, Twins } from "./Pictures.jsx";

function useTwins() {
  const [r, setR] = useState(0.4);
  const off = mismatch(r);
  const done = off < 0.02;
  let say;
  if (done) say = { tone: "good", text: "The same curve. A car's spring and a circuit obey one equation, so whatever you learn about one is true of the other." };
  else if (r < 1.5) say = { tone: "warn", text: "The circuit bounces more than the car. It has too little to use up the energy." };
  else say = { tone: "warn", text: "The circuit is lazier than the car. Too much resistance." };
  return {
    say,
    left: { title: "A car over a kerb, and a circuit", chart: <Twins ohms={r} /> },
    right: { title: "Height of the car, voltage of the capacitor", chart: (
      <LineChart label={`Largest difference ${(off * 100).toFixed(0)} percent`} x={[0, 1.5]} y={[0, 2]} xTicks={[0, 0.5, 1, 1.5]} xLabel="time (s)" yLabel="share of the final value" lines={[{ points: sample((t) => settle(CAR, t), 0, 1.5), tone: "ghost" }, { points: sample((t) => settle(circuit(r), t), 0, 1.5) }]} dots={[{ x: 0.42, y: settle(CAR, 0.42), label: "car", tone: "second" }]} />
    ) },
    controls: <Slider label="Resistor" value={r} min={0.2} max={5} step={0.1} shown={`${r.toFixed(1)} Ω`} onChange={setR} />,
    goal: { text: "Make the circuit move exactly like the car.", done },
    why: [
      ["Newton's law for the car", "m\\ddot x + b\\dot x + kx = f", "300, 1500 and 20 000"],
      ["Kirchhoff's law for the circuit has the same shape", "L\\ddot q + R\\dot q + \\frac{q}{C} = v", `0.3, ${r.toFixed(1)} and 20: a thousand times smaller, which changes nothing`],
    ],
  };
}

function useSwing() {
  const [d, setD] = useState(80);
  const off = (slower(d) - 1) * 100;
  const ok = off <= 1;
  const done = ok && d >= 20;
  let say;
  if (done) say = { tone: "good", text: `At ${d}° the simple answer is ${off.toFixed(1)}% off. Below this, nobody needs the hard equation. Above it, the straight line lies to you.` };
  else if (ok) say = { tone: "warn", text: `Only ${off.toFixed(1)}% off. You can swing wider than this.` };
  else say = { tone: "warn", text: `The real pendulum is ${off.toFixed(1)}% slower than the simple answer. The pull is weaker than the straight line says.` };
  return {
    say,
    left: { title: "How far it swings", chart: <Swing deg={d} /> },
    right: { title: "The pull back to the middle", chart: (
      <LineChart label={`Real pull ${pull(d).toFixed(2)}, straight line ${straight(d).toFixed(2)}`} x={[0, 90]} y={[0, 1.6]} xTicks={[0, 30, 60, 90]} xLabel="angle (degrees)" yLabel="pull (times its weight)" lines={[{ points: [[0, 0], [90, straight(90)]], tone: "ghost" }, { points: sample(pull, 0, 90) }]} dots={[{ x: d, y: straight(d), label: d > 40 ? "simple" : undefined, tone: "second" }, { x: d, y: pull(d) }]} />
    ) },
    controls: <Slider label="Swing" value={d} min={5} max={90} step={1} shown={`${d}°`} onChange={setD} />,
    goal: { text: "Find the widest swing for which the simple answer is within 1%.", done },
    why: [
      ["The real pull is a sine. Near the middle it is almost a line", "\\sin\\theta \\approx \\theta", `at ${d}°: ${pull(d).toFixed(3)} against ${straight(d).toFixed(3)}`],
      ["With the line, the equation has an easy answer", "T = 2\\pi\\sqrt{\\frac{l}{g}}", "the same for every small swing"],
      ["Everything in this course is made straight like this", "\\Delta y \\approx \\left.\\frac{df}{dx}\\right|_{x_0}\\Delta x", "always about one working point, and only near it"],
    ],
  };
}

function useMotor() {
  const [k, setK] = useState(15);
  const [tau, setTau] = useState(1);
  const off = miss(k, tau);
  const done = off < 8;
  const end = speed(k, tau, 1e9);
  let say;
  if (done) say = { tone: "good", text: "That is the motor. Two numbers now tell you what it does for any voltage, and you never opened it." };
  else if (Math.abs(end - 300) > 12) say = { tone: "warn", text: `Look at the end first. Your block settles at ${end.toFixed(0)} rad/s, the motor at about 300.` };
  else say = { tone: "warn", text: `The end is right. Now the start: your block is too ${tau > MOTOR.tau ? "slow" : "quick"}.` };
  return {
    say,
    left: { title: "The motor as a block", chart: <Block into="12 volts" out="speed" top={String(k)} bottom={`${tau.toFixed(2)} s + 1`} /> },
    right: { title: "Seven readings, and your block", chart: (
      <LineChart label={`Furthest reading is ${off.toFixed(0)} away`} x={[0, 2]} y={[0, 400]} xTicks={[0, 0.5, 1, 1.5, 2]} yTicks={[0, 100, 200, 300, 400]} xLabel="time (s)" yLabel="speed (rad/s)" lines={[{ points: sample((t) => speed(k, tau, t), 0, 2) }]} dots={READINGS.map(([x, y]) => ({ x, y, tone: "second" }))} />
    ) },
    controls: (
      <>
        <Slider label="Top" value={k} min={10} max={40} step={1} shown={String(k)} onChange={setK} />
        <Slider label="Bottom" value={tau} min={0.1} max={1.5} step={0.05} shown={`${tau.toFixed(2)} s`} onChange={setTau} />
      </>
    ),
    goal: { text: "Make your block pass through all seven readings.", done },
    why: [
      ["The top number sets where it ends", "K = \\frac{\\text{final speed}}{\\text{volts}}", `300 ÷ 12 = 25. Yours is ${k}`],
      ["The bottom one sets how long it takes", "\\omega(t) = 12K\\,(1 - e^{-t/\\tau})", "after τ seconds it has done 63% of the climb"],
      ["Written as output over input, that is a transfer function", "G(s) = \\frac{\\Omega(s)}{V(s)} = \\frac{K}{\\tau s + 1}", "it assumes the motor starts from rest"],
    ],
  };
}

function useLoop() {
  const [e, setE] = useState(2);
  const g = Math.round(10 ** e / 10 ** (Math.floor(e) - 1)) * 10 ** (Math.floor(e) - 1);
  const d = drop(g);
  const done = d < 1;
  let say;
  if (done) say = { tone: "good", text: `Cut the amplifier in half, and the whole thing loses only ${d.toFixed(1)}%. What sets the result now is two resistors, and those don't change.` };
  else say = { tone: "warn", text: `If the amplifier warms up and loses half its gain, the whole thing loses ${d.toFixed(0)}%.` };
  return {
    say,
    left: { title: "A strong amplifier, held back", chart: <Loop gain={g} total={closed(g)} /> },
    right: { title: "Loss when the amplifier drops to half", chart: (
      <LineChart label={`${d.toFixed(1)} percent`} x={[1, 5]} y={[0, 50]} xTicks={[1, 2, 3, 4, 5]} fmtX={(v) => ["", "10", "100", "1k", "10k", "100k"][v]} xLabel="gain of the amplifier" yLabel="loss (%)" lines={[{ points: sample((v) => drop(10 ** v), 1, 5) }]} marks={[{ y: 1, label: "1%" }]} dots={[{ x: e, y: d }]} />
    ) },
    controls: <Slider label="Amplifier" value={e} min={1} max={5} step={0.05} shown={`× ${g.toLocaleString("en-IN")}`} onChange={setE} />,
    goal: { text: "Make the whole thing lose less than 1% when the amplifier loses half.", done },
    why: [
      ["What comes out is what goes in, minus what comes back, times G", "\\frac{C}{R} = \\frac{G}{1 + GH}", `${g.toLocaleString("en-IN")} ÷ (1 + ${(g / 100).toLocaleString("en-IN")}) = ${closed(g).toFixed(1)}`],
      ["When GH is large, G drops out", "\\frac{G}{1 + GH} \\to \\frac{1}{H} = 100", "you trade gain you don't need for a result you can trust"],
      ["How much of a change gets through is the sensitivity", "S = \\frac{1}{1 + GH}", `here ${(1 / (1 + g / 100)).toPrecision(2)} for a small change`],
    ],
  };
}

const STEPS = [
  { id: "twins", tab: "Twins", q: "What do a car and a circuit share?", intro: "A car wheel climbs a kerb, and the body follows. Switch on a circuit, and its capacitor follows.", use: useTwins },
  { id: "line", tab: "Straight", q: "When is simple good enough?", intro: "The easy pendulum formula replaces a curve by a straight line. Swing it and see what that costs.", use: useSwing },
  { id: "block", tab: "Block", q: "Can you describe a motor with two numbers?", intro: "Someone switched on 12 V and wrote down the speed seven times. Find the block that does the same.", use: useMotor },
  { id: "loop", tab: "Loop", q: "Why throw gain away?", intro: "A hundredth of the output is taken back from the input. Watch what that does when the amplifier gets tired.", use: useLoop },
];

/** One equation, many machines: models, straight lines, transfer functions and the feedback formula. */
export default function OneEquation({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
