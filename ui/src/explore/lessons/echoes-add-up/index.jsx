import { useState } from "react";
import { Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { PUSH, answer, averaged, heard, humLeft, loudest, push, raw, room, slid } from "./maths.js";

const each = (gap) => [0, 1, 2].map((i) => ({ points: sample((t) => room(t - i * gap), 0, 8, 400), tone: "ghost" }));

function useClaps() {
  const [gap, setGap] = useState(2);
  const top = loudest(gap);
  const done = top >= 2;
  let say;
  if (done) say = { tone: "good", text: `${top.toFixed(1)} times one clap. The echoes had no time to die, so they piled up. The output is just every echo, shifted and added.` };
  else say = { tone: "warn", text: `The loudest moment is ${top.toFixed(1)} times one clap. Each echo has nearly gone when the next clap comes.` };
  return {
    say,
    left: { title: "Three claps, and the echo of each", chart: (
      <LineChart label={`Three echoes, ${gap.toFixed(1)} seconds apart`} x={[0, 8]} y={[0, 3]} xLabel="time (s)" yLabel="loudness" lines={each(gap)} />
    ) },
    right: { title: "What you hear: all of them added", chart: (
      <LineChart label={`Loudest ${top.toFixed(1)}`} x={[0, 8]} y={[0, 3]} xLabel="time (s)" yLabel="loudness" lines={[{ points: sample((t) => heard(gap, t), 0, 8, 800), tone: done ? "good" : "second" }]} marks={[{ y: 2, label: "twice one clap" }]} />
    ) },
    controls: <Slider label="Time between" value={gap} min={0.1} max={3} step={0.1} shown={`${gap.toFixed(1)} s`} onChange={setGap} />,
    goal: { text: "Make the sound at least twice as loud as one clap.", done },
    why: [
      ["Know the answer to one clap, and you know the answer to any sound", "y[n] = \\sum_k x[k]\\,h[n-k]", "each clap x[k] starts its own copy of the echo h"],
      ["This needs only two things of the room", "\\text{linear, and the same at all times}", "that is what LTI means"],
    ],
  };
}

function useSlide() {
  const [t, setT] = useState(0.6);
  const y = answer(t);
  const done = Math.abs(t - PUSH) <= 0.1;
  let say;
  if (done) say = { tone: "good", text: `The shaded area is greatest here, ${y.toFixed(2)}. It is the moment the push ends. After this, only echoes are left.` };
  else if (t < PUSH) say = { tone: "warn", text: `The two overlap by an area of ${y.toFixed(2)}, and that is the output at ${t.toFixed(1)} s. More of the push is still to come.` };
  else say = { tone: "warn", text: `The push is over. The overlap slides away and the output has faded to ${y.toFixed(2)}.` };
  return {
    say,
    left: { title: "The push in grey, and the echo, flipped and slid along", chart: (
      <LineChart label={`Overlap ${y.toFixed(2)} at ${t.toFixed(1)} seconds`} x={[-3, 6]} y={[0, 1.5]} xTicks={[-2, 0, 2, 4, 6]} yTicks={[0, 0.5, 1, 1.5]} xLabel="time (s)" areas={[{ points: sample((q) => slid(t, q), 0, Math.max(0.001, Math.min(t, PUSH)), 200), tone: "good" }]} lines={[{ points: [[-3, 0], [0, 0], [0, 1], [2, 1], [2, 0], [6, 0]], tone: "ghost" }, { points: [...sample((q) => room(t - q), -3, t, 200), [t, 0], [6, 0]], tone: "second" }]} marks={[{ x: t, label: "now" }]} />
    ) },
    right: { title: "The output: the size of that area", chart: (
      <LineChart label={`Output ${y.toFixed(2)}`} x={[0, 6]} y={[0, 1.5]} yTicks={[0, 0.5, 1, 1.5]} xLabel="time (s)" yLabel="output" lines={[{ points: sample(answer, 0, 6), tone: "ghost" }, { points: sample(answer, 0, Math.max(t, 0.01)) }]} dots={[{ x: t, y, tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Now" value={t} min={0} max={6} step={0.1} shown={`${t.toFixed(1)} s`} onChange={setT} />,
    goal: { text: "Slide to the moment when the output is greatest.", done },
    why: [
      ["Flip, slide, multiply, add", "y(t) = \\int x(\\tau)\\,h(t-\\tau)\\,d\\tau", "flipped, because the oldest part of the push has echoed the longest"],
      ["Here it can be done by hand", "y(t) = 1 - e^{-t}\\ \\text{while the push lasts}", `at ${t.toFixed(1)} s it is ${y.toFixed(2)}`],
    ],
  };
}

function useHum() {
  const [ms, setMs] = useState(13);
  const left = humLeft(ms);
  const done = left < 0.02;
  let say;
  if (done) say = { tone: "good", text: `Gone. Over ${ms === 20 ? "one whole cycle" : "whole cycles"} the ups and downs cancel exactly. Good multimeters average over whole mains cycles for this very reason.` };
  else say = { tone: "warn", text: `${Math.round(left * 100)}% of the hum is still there. A longer average is not always a better one.` };
  return {
    say,
    left: { title: "The reading with mains hum, and after averaging", chart: (
      <LineChart label={`${Math.round(left * 100)} percent of the hum is left`} x={[0, 80]} y={[0, 2]} xLabel="time (ms)" yLabel="voltage (V)" lines={[{ points: sample(raw, 0, 80, 400), tone: "ghost" }, { points: sample((t) => averaged(ms, t), 0, 80, 400), tone: done ? "good" : "second" }]} />
    ) },
    right: { title: "Hum that is left, for every length", chart: (
      <LineChart label={`${Math.round(left * 100)} percent at ${ms} milliseconds`} x={[2, 60]} y={[0, 100]} xTicks={[10, 20, 30, 40, 50, 60]} xLabel="averaged over (ms)" yLabel="hum left (%)" lines={[{ points: sample((q) => humLeft(q) * 100, 2, 60, 400) }]} dots={[{ x: ms, y: left * 100, tone: done ? "good" : "second" }]} />
    ) },
    controls: <Slider label="Average over" value={ms} min={2} max={60} step={0.5} shown={`${ms} ms`} onChange={setMs} />,
    goal: { text: "Get rid of the 50 Hz hum completely.", done },
    why: [
      ["An average is a convolution with a box", "y(t) = \\frac1T\\int_{t-T}^{t} x(\\tau)\\,d\\tau", `T = ${ms} ms`],
      ["What a box does to each frequency", "|H| = \\left|\\frac{\\sin \\pi fT}{\\pi fT}\\right|", "zero whenever f × T is a whole number: 50 Hz × 20 ms = 1"],
    ],
  };
}

const STEPS = [
  { id: "claps", tab: "Claps", q: "What happens when echoes meet?", intro: "Clap once in an empty hall and the sound dies away. Now clap three times, and choose how quickly.", use: useClaps },
  { id: "slide", tab: "Slide", q: "And if the sound never stops to breathe?", intro: "A steady push is countless tiny claps, each with its own echo. Flip the echo around, slide it along, and the shared area is the answer.", use: useSlide },
  { id: "hum", tab: "Use it", q: "What is it good for?", intro: "You are measuring a steady 1 V, but the mains adds a hum. Averaging the last few milliseconds is a convolution too.", use: useHum },
];

/** Every echo adds up: convolution from echoes, by sliding, and as an average. */
export default function EchoesAddUp({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
