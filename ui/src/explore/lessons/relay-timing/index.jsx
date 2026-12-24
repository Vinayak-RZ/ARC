import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { dialFor, tripTime } from "./maths.js";
import { BREAKER, COAST, DIALS, FAR, FEEDER, GAP, GAPS, LOAD, NEAR, ONE, RELAY_A, RELAY_B, TWO, acts, amps, gapRace } from "./cases.js";
import { sayDials, sayGap, sayOne, sayTwo } from "./say.js";
import { Disc, Feeder, LOW, Race, RelayChart } from "./pictures.jsx";

const log = Math.log10;
const s2 = (v) => (Number.isFinite(v) ? `${v.toFixed(2)} s` : "never");
const FORMULA = "t = \\frac{0.14 \\times TMS}{PSM^{0.02} - 1}";
const FaultSlider = ({ x, onChange }) => <Slider label="Fault at" value={x} {...ONE.controls.x} shown={`${x} km`} onChange={onChange} />;

function useOne() {
  const [x, setX] = useState(ONE.start.x);
  const i = amps(x);
  const t = tripTime(RELAY_A, i);
  return {
    say: sayOne({ x, amps: i, pickup: RELAY_A.pickup, time: t }),
    left: { title: "Drag the fault along the line", chart: <Feeder x={x} amps={i} onMove={setX} a={{ text: `trips in ${s2(t)}`, state: "open" }} lit={[false, false]} /> },
    right: { title: "How long the relay waits", chart: <RelayChart curves={[{ relay: RELAY_A }]} yMax={2} bands={[{ from: LOW, to: log(RELAY_A.pickup), tone: "good", label: "ignored" }]} dots={[{ x: log(i), y: t, label: s2(t) }]} /> },
    controls: <FaultSlider x={x} onChange={setX} />,
    goal: { text: "Find a fault that the relay clears in under 0.45 s.", done: ONE.done({ x }) },
    why: [
      ["Current for a fault at x", "I = \\frac{V/\\sqrt{3}}{Z_{source} + Z_{line}\\,x}", `11 kV line: 6351 ÷ (1.0 + 0.4 × ${x}) = ${Math.round(i)} A`],
      ["The waiting time (normal inverse, IDMT)", FORMULA, `PSM = ${Math.round(i)} ÷ ${RELAY_A.pickup} = ${(i / RELAY_A.pickup).toFixed(2)}, time dial TMS = ${RELAY_A.dial}`],
    ],
  };
}

function useTwo() {
  const [x, setX] = useState(TWO.start.x);
  const [stuck, setStuck] = useState(TWO.start.stuck);
  const i = amps(x);
  const { past, tA, tB, by } = acts({ x, stuck });
  const a = { text: by === "A" ? `trips at ${s2(tA)}` : `would wait ${s2(tA)}`, state: by === "A" ? "open" : "closed" };
  const b = { text: !past ? "sees nothing" : stuck ? "jammed shut" : `trips at ${s2(tB)}`, state: stuck ? "stuck" : by === "B" ? "open" : "closed" };
  return {
    say: sayTwo({ past, tA, tB, stuck }),
    left: { title: "Drag the fault past relay B", chart: <Feeder x={x} amps={i} onMove={setX} a={a} b={b} lit={[by === "B", false]} /> },
    right: {
      title: "Two relays, one current",
      chart: <RelayChart curves={[{ relay: RELAY_A }, { relay: RELAY_B, tone: "second" }]} yMax={2} marks={[{ x: log(i) }]} dots={[{ x: log(i), y: tA, label: `A ${s2(tA)}` }, ...(past ? [{ x: log(i), y: tB, tone: "second", label: `B ${s2(tB)}` }] : [])]} />,
    },
    controls: (
      <>
        <FaultSlider x={x} onChange={setX} />
        <Choice label="Breaker B" value={stuck} options={[[false, "Works"], [true, "Jammed"]]} onChange={setStuck} />
      </>
    ),
    goal: { text: "Make relay A clear a fault that relay B should have cleared.", done: TWO.done({ x, stuck }) },
    why: [
      ["Same current, different pickup", "PSM = \\frac{I}{I_{pickup}}", `A: ${Math.round(i)} ÷ ${RELAY_A.pickup} = ${(i / RELAY_A.pickup).toFixed(1)}. ${past ? `B: ${Math.round(i)} ÷ ${RELAY_B.pickup} = ${(i / RELAY_B.pickup).toFixed(1)}` : "B carries none of it"}`],
      ["Each relay's wait", FORMULA, `TMS is ${RELAY_A.dial} for A and ${RELAY_B.dial} for B. The relay nearest the fault is set fastest`],
    ],
  };
}

const TURN = 750; // degrees of travel for each unit of the time dial, chosen so the drawing fits one turn

function useDials() {
  const [pickup, setPickup] = useState(DIALS.start.pickup);
  const [dial, setDial] = useState(DIALS.start.dial);
  const relay = { pickup, dial };
  const [tFar, tLoad] = [tripTime(relay, FAR), tripTime(relay, LOAD)];
  const speed = (t) => (Number.isFinite(t) ? (TURN * dial) / t : 0);
  return {
    say: sayDials({ pickup, dial, load: LOAD, far: FAR, tLoad, tFar }),
    left: { title: "The disc inside the relay", chart: <Disc travel={TURN * dial} speed={speed(tFar)} loadSpeed={speed(tLoad)} /> },
    right: {
      title: "The relay's curve",
      chart: <RelayChart curves={[{ relay }]} yMax={3.2} bands={[{ from: LOW, to: log(pickup), tone: "good", label: "ignored" }]} marks={[{ x: log(LOAD), label: "busiest load" }]} dots={[{ x: log(FAR), y: tFar, label: `fault ${s2(tFar)}` }]} />,
    },
    controls: (
      <>
        <Slider label="Pickup" value={pickup} {...DIALS.controls.pickup} shown={`${pickup} A`} onChange={setPickup} />
        <Slider label="Time dial" value={dial} {...DIALS.controls.dial} shown={dial.toFixed(2)} onChange={setDial} />
      </>
    ),
    goal: { text: `Put the pickup at least a quarter above the ${LOAD} A load, and still clear the fault within 0.6 s.`, done: DIALS.done(relay) },
    why: [
      ["Pickup (plug setting) decides if it moves", "I_{load} \\times 1.25 \\le I_{pickup} < I_{fault}", `${LOAD * 1.25} A ≤ ${pickup} A < ${Math.round(FAR)} A${pickup < LOAD * 1.25 ? " is not met" : ""}`],
      ["The time dial (TMS) decides when", FORMULA, `0.14 × ${dial.toFixed(2)} ÷ (${(FAR / pickup).toFixed(2)}^0.02 − 1) = ${s2(tFar)}. Twice the dial is twice the time`],
    ],
  };
}

function useGaps() {
  const [dial, setDial] = useState(GAPS.start.dial);
  const r = gapRace(dial);
  const a = { text: r.tripA ? `trips at ${s2(r.tA)}` : "stays closed", state: r.tripA ? "open" : "closed" };
  const b = { text: `trips at ${s2(r.tB)}`, state: "open" };
  return {
    say: sayGap({ ...r, need: GAP }),
    left: { title: "Both relays count from the same moment", chart: <Race r={r} need={GAP} coast={COAST} /> },
    right: { title: "Who loses power", chart: <Feeder x={FEEDER.busB} amps={NEAR} a={a} b={b} lit={[!r.tripA, false]} /> },
    controls: <Slider label="A's time dial" value={dial} {...GAPS.controls.dial} shown={dial.toFixed(2)} onChange={setDial} />,
    goal: { text: `Find relay A's quickest setting that still leaves a ${GAP} s gap.`, done: GAPS.done({ dial }) },
    why: [
      ["What the gap has to cover (coordination interval)", "t_{breaker} + t_{coast} + t_{errors} + t_{spare}", `${BREAKER.toFixed(2)} + ${COAST.toFixed(2)} + 0.05 + 0.10 = ${GAP} s, a typical split`],
      ["Setting relay A from relay B", "TMS_A = \\frac{(t_B + 0.35)(PSM_A^{0.02} - 1)}{0.14}", `(${r.tB.toFixed(3)} + ${GAP}) gives ${dialFor(RELAY_A, NEAR, r.tB + GAP).toFixed(3)}. The fault is just past B, where the current is largest and the gap is smallest`],
    ],
  };
}

const STEPS = [
  { id: "one", tab: "One relay", q: "Why does a bigger fault trip sooner?", intro: "A relay watches the current and opens the breaker when there is too much. This one waits first, and how long depends on the current.", use: useOne },
  { id: "two", tab: "Two relays", q: "Two relays see it. Who goes first?", intro: "Relay B sits half way along the line. Past it, the same fault current runs through both relays.", use: useTwo },
  { id: "dials", tab: "The dials", q: "What do the two settings do?", intro: "In older relays the current turns a metal disc until it touches a contact. One setting holds the disc still, the other sets how far it turns.", use: useDials },
  { id: "gap", tab: "The gap", q: "What if the gap is too small?", intro: "Breaker B needs time to open, and relay A's disc coasts on for a moment after the current stops. Relay A has to allow for both.", use: useGaps },
];

const NOTE = "These numbers are worked out in your browser and are unchecked. The feeder is fed from one end, faults have no resistance, and the towns' own load is left out of the fault current. Digital relays have no disc, but they follow the same curves.";

/** Overcurrent relays: the inverse curve, grading two of them, the two settings, and the gap between them. */
export default function RelayTiming({ onDone }) {
  return <Lesson steps={STEPS} note={NOTE} onDone={onDone} />;
}
