import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { LineChart } from "../../kit/LineChart.jsx";
import { sample } from "../../kit/plot.js";
import { CT, LIMIT, copy, error, kept, openWave, outside, seen, terminal } from "./maths.js";
import { Ring } from "./Ring.jsx";

const TAU = 2 * Math.PI;
const minus = (v, d) => v.toFixed(d).replace("-", "−");

function useLeads() {
  const [m, setM] = useState(80);
  const e = error(m);
  const good = e >= -1;
  const done = good && m >= 30;
  const reads = 400 * (1 + e / 100);
  let say;
  if (done) say = { tone: "good", text: `It reads ${reads.toFixed(0)} A for 400 A, inside the 1% it promises, with leads as long as they can be.` };
  else if (good) say = { tone: "warn", text: `It reads ${reads.toFixed(0)} A, well inside 1%. The meter could be further away.` };
  else say = { tone: "bad", text: `It reads ${reads.toFixed(0)} A for 400 A, more than 1% too low. Pushing 5 A down long wires takes voltage, and the iron keeps some current to make it.` };
  return {
    say,
    left: { title: "One turn in, 80 turns out", chart: <Ring amps={400} reading={reads.toFixed(0)} long={m / 100} note={`${m} m of cable`} /> },
    right: { title: "How far the reading is off", chart: (
      <LineChart label={`${minus(e, 1)} percent at ${m} metres`} x={[0, 100]} y={[-3, 0]} yTicks={[-3, -2, -1, 0]} xLabel="cable (m)" yLabel="error (%)" lines={[{ points: sample(error, 0, 100) }]} marks={[{ y: -1, label: "allowed" }]} dots={[{ x: m, y: e }]} />
    ) },
    controls: <Slider label="Cable" value={m} min={5} max={100} step={1} shown={`${m} m`} onChange={setM} />,
    goal: { text: "Put the meter as far away as you can, and stay within 1%.", done },
    why: [
      ["80 turns out for one turn in", "I_s = \\frac{I_p}{80}", "400 A becomes 5 A, which a meter can take"],
      ["What the winding must drive is its burden", "S = I_s^2 R", `5² × ${outside(m).toFixed(2)} Ω = ${(25 * outside(m)).toFixed(0)} VA. This one is built for 15 VA`],
      ["The iron takes its share first", "\\text{error} = -\\frac{I_e}{I_s}\\times100\\%", `${kept(m).toFixed(3)} A of 5 A = ${minus(e, 1)}%. We treat it as in step with the current, the worst case`],
    ],
  };
}

function useFault() {
  const [t, setT] = useState(20);
  const share = seen(t);
  const whole = t <= LIMIT;
  const done = whole && t >= 9.5;
  let say;
  if (done) say = { tone: "good", text: `${t} times normal, ${(t * 400).toLocaleString("en-IN")} A, and still a true copy. Beyond this the iron is full before the wave is over.` };
  else if (whole) say = { tone: "warn", text: `A true copy. The ring can take a bigger fault than this.` };
  else say = { tone: "bad", text: `The iron fills up in the middle of each half wave, and the copy stops. The relay sees only ${Math.round(share * 100)}% of the fault, and may trip late.` };
  return {
    say,
    left: { title: "The fault, and the copy that comes out", chart: (
      <LineChart label={`The copy carries ${Math.round(share * 100)} percent`} x={[0, 40]} y={[-32, 32]} yTicks={[-30, -20, -10, 0, 10, 20, 30]} xLabel="time (ms)" yLabel="times normal" lines={[{ points: sample((ms) => t * Math.sin((TAU * ms) / 20), 0, 40), tone: "ghost" }, { points: sample((ms) => copy(t, (TAU * ms) / 20), 0, 40) }]} />
    ) },
    right: { title: "How much of the fault the relay sees", chart: (
      <LineChart label={`${Math.round(share * 100)} percent`} x={[1, 30]} y={[0, 110]} xTicks={[1, 10, 20, 30]} yTicks={[0, 25, 50, 75, 100]} xLabel="fault (times normal)" yLabel="seen (%)" lines={[{ points: sample((v) => seen(v) * 100, 1, 30) }]} dots={[{ x: t, y: share * 100 }]} />
    ) },
    controls: <Slider label="Fault" value={t} min={1} max={30} step={0.5} shown={`${t}× normal`} onChange={setT} />,
    goal: { text: "Find the biggest fault that still gets through whole.", done },
    why: [
      ["Magnetism in the iron adds up over time", "\\phi = \\int v\\,dt", "a bigger current needs a bigger voltage, so the iron fills sooner"],
      ["The label gives the limit", "\\text{5P10}", "within 5%, up to 10 times normal current, at the rated burden. Shorter leads push the limit up"],
      ["What we left out", "i = I(\\sin(\\omega t - \\theta) + \\sin\\theta\\,e^{-t/\\tau})", "a real fault often starts off centre, which fills the iron even sooner"],
    ],
  };
}

const NAMES = { meter: "meter connected", open: "wires left open", joined: "wires joined together" };

function useUnplug() {
  const [state, setState] = useState("meter");
  const [amps, setAmps] = useState(400);
  const v = terminal(state, amps);
  const done = state === "joined";
  let say;
  if (done) say = { tone: "good", text: `Nearly 0 V. The current just goes round, and you can take the meter away safely. Always join the wires first.` };
  else if (state === "open") say = { tone: "bad", text: `${Math.round(v)} V between the wires, enough to ${v > 300 ? "kill you and burn the ring" : "hurt you badly"}. With nowhere for the 5 A to go, all of the big current now magnetises the iron.` };
  else say = { tone: "warn", text: `Only ${v.toFixed(1)} V, as long as the meter is there. Now it has to come out for repair. What do you do with the wires?` };
  return {
    say,
    left: { title: "The two wires", chart: <Ring amps={amps} state={state} reading={state === "open" ? `${Math.round(v)} V` : amps} note={NAMES[state]} long={0.4} /> },
    right: { title: "Voltage between the wires", chart: (
      <LineChart label={`Peaks at ${v.toFixed(1)} volts`} x={[0, 40]} y={[-900, 900]} yTicks={[-800, -400, 0, 400, 800]} xLabel="time (ms)" yLabel="voltage (V)" lines={[{ points: Array.from({ length: 801 }, (_, i) => [i / 20, state === "open" ? openWave(amps, (TAU * i) / 400) : v * Math.sin((TAU * i) / 400)]), tone: state === "open" ? "bad" : undefined }]} />
    ) },
    controls: (
      <>
        <Choice label="Wires" value={state} options={[["meter", "Meter connected"], ["open", "Unplugged"], ["joined", "Joined together"]]} onChange={setState} />
        <Slider label="Big conductor" value={amps} min={40} max={400} step={20} shown={`${amps} A`} onChange={setAmps} />
      </>
    ),
    goal: { text: "Get the meter out without a dangerous voltage.", done },
    why: [
      ["Normally the two currents cancel in the iron", "N_p I_p - N_s I_s \\approx 0", "take I_s away, and all of N_p I_p magnetises the iron"],
      ["It flips from full one way to full the other, very fast", "v = N\\frac{d\\phi}{dt}", "so the voltage comes as two sharp spikes in every cycle"],
      ["A voltage transformer is the opposite", "\\frac{V_p}{V_s} = \\frac{N_p}{N_s}", "never join its wires: that is a short circuit"],
    ],
  };
}

const STEPS = [
  { id: "leads", tab: "Leads", q: "How far away can the meter be?", intro: "The big conductor passes once through an iron ring. The meter hangs on a winding of 80 turns, at the end of a cable.", use: useLeads },
  { id: "fault", tab: "Fault", q: "What if the current is far too big?", intro: "In a short circuit the relay needs a true copy of the current. The iron can only hold so much magnetism.", use: useFault },
  { id: "unplug", tab: "Unplug", q: "Why must you never just unplug it?", intro: "The meter is broken and has to come out while the power stays on.", use: useUnplug },
];

/** Measuring 400 amps safely: current transformers, their burden, their limit, and the rule about open wires. */
export default function SafeAmps({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
