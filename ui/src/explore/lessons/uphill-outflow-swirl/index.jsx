import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { HERE, LEAK, STEEPEST, UPHILL, curl, grad, outflow, river, slope } from "./maths.js";
import { Hill, Leak, River } from "./Pictures.jsx";

const num = (v, d = 1) => v.toFixed(d).replace("-", "−");

function useHill() {
  const [deg, setDeg] = useState(20);
  const v = slope(deg);
  const done = v >= 0.995 * STEEPEST;
  const [gx, gy] = grad(...HERE);
  let say;
  if (done) say = { tone: "good", text: `${v.toFixed(0)} m up for every 100 m: the steepest way. It crosses the ring at a right angle. This direction, with this steepness, is the gradient.` };
  else if (Math.abs(v) < 3) say = { tone: "warn", text: "Level. You are walking along the ring, neither up nor down." };
  else say = { tone: "warn", text: `${Math.abs(v).toFixed(0)} m ${v > 0 ? "up" : "down"} for every 100 m you walk this way.` };
  return {
    say,
    left: { title: "The hill from above", chart: <Hill deg={deg} /> },
    right: { title: "How steep it is, for every direction", chart: (
      <LineChart label={`${num(v, 0)} metres of climb facing ${deg} degrees`} x={[0, 360]} y={[-60, 60]} xTicks={[0, 90, 180, 270, 360]} xLabel="direction (degrees from east)" yLabel="climb (m per 100 m)" lines={[{ points: sample(slope, 0, 360) }]} marks={[{ y: 0, label: "level" }]} dots={[{ x: deg, y: v }]} />
    ) },
    controls: <Slider label="Direction" value={deg} min={0} max={360} step={1} shown={`${deg}°`} onChange={setDeg} />,
    goal: { text: "Turn until you face the steepest way up.", done },
    why: [
      ["Two slopes, east and north, say everything", "\\nabla h = \\left(\\frac{\\partial h}{\\partial x}, \\frac{\\partial h}{\\partial y}\\right)", `here (${num(gx, 0)}, ${num(gy, 0)}), which points ${UPHILL.toFixed(0)}° from east`],
      ["Any other direction gets a share of it", "\\text{climb} = |\\nabla h|\\cos\\theta", `at most ${STEEPEST.toFixed(0)}, and 0 at a right angle. In a circuit, E = −∇V says the same about voltage`],
    ],
  };
}

function useLeak() {
  const [x, setX] = useState(-1.5);
  const net = outflow(x, 0);
  const done = net > LEAK.rate / 2;
  let say;
  if (done) say = { tone: "good", text: `${net.toFixed(0)} litres a second leave the box, and none come in. The leak is inside. Slide around: any box that holds the leak says ${LEAK.rate}.` };
  else say = { tone: "warn", text: "What comes in on one side leaves by the others, so it adds up to 0. The water spreads out, but none of it starts here." };
  return {
    say,
    left: { title: "Water spreading, in litres a second across each side", chart: <Leak x={x} /> },
    right: { title: "Total out of the box", chart: (
      <LineChart label={`${net.toFixed(0)} litres a second`} x={[-2.5, 2.5]} y={[-2, 12]} xTicks={[-2, -1, 0, 1, 2]} yTicks={[0, 5, 10]} xLabel="place of the box (m)" yLabel="net flow out (L/s)" lines={[{ points: sample((v) => outflow(v, 0), -2.5, 2.5) }]} dots={[{ x, y: net }]} />
    ) },
    controls: <Slider label="Box" value={x} min={-2.5} max={2.5} step={0.1} shown={`${num(x)} m`} onChange={setX} />,
    goal: { text: "Use the total to find the leak.", done },
    why: [
      ["Add up the flow through every side", "\\oint \\mathbf{F}\\cdot d\\mathbf{S} = \\text{what starts inside}", `here ${net.toFixed(0)} L/s`],
      ["Shrink the box to a point, and divide by its size", "\\nabla\\cdot\\mathbf{F} = \\frac{\\partial F_x}{\\partial x} + \\frac{\\partial F_y}{\\partial y}", "this is the divergence. With charge in place of water, it is Gauss's law"],
    ],
  };
}

function useRiver() {
  const [y, setY] = useState(0.6);
  const c = curl(y);
  const done = Math.abs(c) < 0.1;
  let say;
  if (done) say = { tone: "good", text: "The water is fastest here, but equally fast on both sides of the wheel. It drifts along without turning, so the curl is zero." };
  else say = { tone: "warn", text: `The water runs dead straight, yet the wheel turns ${c > 0 ? "anticlockwise" : "clockwise"}. The side nearer the middle is pushed harder.` };
  return {
    say,
    left: { title: "A paddle wheel in a river", chart: <River y={y} /> },
    right: { title: "How hard it is turned", chart: (
      <LineChart label={`Curl ${num(c)} per second`} x={[-1, 1]} y={[-3, 3]} xTicks={[-1, -0.5, 0, 0.5, 1]} xLabel="place across the river" yLabel="curl (1/s)" lines={[{ points: [[-1, curl(-1)], [1, curl(1)]] }, { points: sample(river, -1, 1), tone: "ghost" }]} marks={[{ y: 0 }]} dots={[{ x: y, y: c }]} />
    ) },
    controls: <Slider label="Wheel" value={y} min={-0.7} max={0.7} step={0.02} shown={num(y, 2)} onChange={setY} />,
    goal: { text: "Find where the wheel floats without turning.", done },
    why: [
      ["Curl compares the push on opposite sides", "(\\nabla\\times\\mathbf{F})_z = \\frac{\\partial F_y}{\\partial x} - \\frac{\\partial F_x}{\\partial y}", `the speed is 1.5(1 − y²), so the curl is 3y = ${num(c)}`],
      ["The grey line is the speed of the water", "\\oint \\mathbf{F}\\cdot d\\mathbf{l} = \\int (\\nabla\\times\\mathbf{F})\\cdot d\\mathbf{S}", "Stokes: the push around an edge is all the small swirls inside. Around a wire, the swirl of the magnetic field is the current"],
    ],
  };
}

const STEPS = [
  { id: "grad", tab: "Uphill", q: "Which way is straight up?", intro: "You stand on a hillside in fog. Turn around, and feel how steep it is each way.", use: useHill },
  { id: "div", tab: "Outflow", q: "Where does the water come from?", intro: "Water spreads from a crack in the floor. The box counts what crosses its sides: plus is out, minus is in.", use: useLeak },
  { id: "curl", tab: "Swirl", q: "Can straight water make a wheel turn?", intro: "The river is fastest in the middle and slow at the banks. Move the wheel across it.", use: useRiver },
];

/** Uphill, outflow, swirl: gradient, divergence and curl as things you can feel. */
export default function UphillOutflowSwirl({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
