import { useState } from "react";
import { Choice, Lesson, Slider } from "../../kit/Lesson.jsx";
import { clamp } from "../../kit/plot.js";
import { angle, arcRoom, reading, seen, size } from "./maths.js";
import { ARC, CIRCLE, LINE, RATIO, SHORT, SOURCES, WAITS, ZONED, ZONES, zone1, zoneArc, zoneShort } from "./cases.js";
import { sayArc, sayCircle, sayRatio, sayZones } from "./say.js";
import { ImpedancePlane, LineView } from "./pictures.jsx";

const OHMS = size(LINE.perKm);
const REACH = ZONES[0] * OHMS;
const FULL = (LINE.kV * 1000) / Math.sqrt(3);
const z1 = (v) => v.toFixed(1);
const rect = ([r, x]) => `${z1(r)} ${x < 0 ? "−" : "+"} j${z1(Math.abs(x))} Ω`;

/** A fault position with its slider, kept inside the step's own range. */
function useFault(step) {
  const [km, set] = useState(step.start.km);
  const { min, max } = step.controls.km;
  const setKm = (v) => set(clamp(Math.round(v), min, max));
  return [km, setKm, <Slider key="km" label="Fault at" value={km} {...step.controls.km} shown={`${km} km`} onChange={setKm} />];
}

function useRatio() {
  const [km, setKm, slider] = useFault(RATIO);
  const [source, setSource] = useState(RATIO.start.source);
  const { volts, amps } = reading(LINE, km, SOURCES[source]);
  const z = seen(LINE.perKm, km);
  return {
    say: sayRatio({ volts, amps, ohms: size(z), km, weak: source === "weak" }),
    left: { title: "Drag the fault: the voltage runs out where it is", chart: <LineView span={[0, 100]} km={km} onMove={setKm} volts={{ relay: volts / 1000, full: FULL / 1000 }} amps={amps} /> },
    right: { title: "Voltage ÷ current, as a point", chart: <ImpedancePlane z={z} reach={LINE.length} tone="good" label={`${z1(size(z))} Ω`} /> },
    controls: (
      <>
        {slider}
        <Choice label="Source" value={source} options={[["strong", "Strong"], ["weak", "Weak"]]} onChange={setSource} />
      </>
    ),
    goal: { text: "Switch to the weak source, then find the fault that reads 33 Ω.", done: RATIO.done({ km, source }) },
    why: [
      ["The current cancels", "Z = \\frac{V}{I} = \\frac{I\\,x\\,z}{I} = x\\,z", `${km} km × ${OHMS.toFixed(3)} Ω per km = ${z1(size(z))} Ω. The source only sets I`],
      ["Two parts: resistance and reactance", "z = 0.1 + j0.4\\ \\Omega/\\text{km}", `here ${rect(z)}, always at ${angle(z).toFixed(0)}° for a solid fault on this line`],
    ],
  };
}

function useCircle() {
  const [km, setKm, slider] = useFault(CIRCLE);
  const z = seen(LINE.perKm, km);
  const hit = zone1(km);
  const say = sayCircle({ km, hit, length: LINE.length });
  const zone = { km: ZONES[0], text: "trips at once", name: "80 km", hit };
  return {
    say,
    left: { title: "Drag the fault along the line", chart: <LineView span={[-30, 140]} km={km} onMove={setKm} zones={[zone]} /> },
    right: { title: "Trip if the point is inside the circle", chart: <ImpedancePlane z={z} zones={[zone]} tone={say.tone} reach={140} /> },
    controls: slider,
    goal: { text: "Find a fault on this line that the circle misses.", done: CIRCLE.done({ km }) },
    why: [
      ["The mho circle", "|Z| < Z_{reach}\\cos(\\phi - \\theta_{line})", km === 0 ? "at Z = 0 the point is on the edge, for any angle" : `|Z| = ${z1(size(z))} Ω at φ = ${angle(z).toFixed(0)}°, reach ${z1(REACH)} Ω at 76°`],
      ["Why it only looks forward", "\\cos(\\phi - \\theta_{line}) < 0", "for a fault behind the relay, so no point there can be inside"],
    ],
  };
}

function useZones() {
  const [km, setKm, slider] = useFault(ZONED);
  const [reach, setReach] = useState(ZONED.start.reach);
  const read = km * SHORT;
  const zone = zoneShort(km, reach);
  const say = sayZones({ km, read, zone, length: LINE.length, waits: WAITS });
  const zones = [reach, ZONES[1], ZONES[2]].map((far, i) => ({ km: far, name: `${i + 1}`, text: `zone ${i + 1}: ${i ? `after ${WAITS[i]}` : WAITS[i]}`, hit: zone === i + 1 }));
  return {
    say,
    left: { title: "Three zones, three waits", chart: <LineView span={[-10, 172]} km={km} onMove={setKm} zones={zones} read={read} /> },
    right: { title: "Solid: the reading. Hollow: the true fault", chart: <ImpedancePlane z={seen(LINE.perKm, read)} ghost={seen(LINE.perKm, km)} zones={zones} tone={say.tone} /> },
    controls: (
      <>
        {slider}
        <Choice label="Zone 1 reach" value={reach} options={[[80, "80 km"], [100, "100 km"]]} onChange={setReach} />
      </>
    ),
    goal: { text: "Set zone 1 to the whole line, then find a fault it wrongly trips for.", done: ZONED.done({ km, reach }) },
    why: [
      ["Why zone 1 stops short", "0.8\\,Z_{line}", `reading 10% short, zone 1 acts for faults up to ${Math.floor(reach / SHORT)} km. The line ends at ${LINE.length} km`],
      ["Zones 2 and 3", "1.2\\,Z_{line} \\quad Z_{line} + 1.2\\,Z_{next}", `${ZONES[1]} km and ${ZONES[2]} km. They reach too far on purpose, and the wait makes that safe`],
    ],
  };
}

function useArc() {
  const [km, setKm, slider] = useFault(ARC);
  const [arc, setArc] = useState(ARC.start.arc);
  const z = seen(LINE.perKm, km, arc);
  const zone = zoneArc(km, arc);
  const planned = zoneArc(km, 0);
  const say = sayArc({ km, arc, zone, planned, waits: WAITS });
  const zones = ZONES.map((far, i) => ({ km: far, name: `${i + 1}`, hit: zone === i + 1 }));
  const room = arcRoom(LINE.perKm, ZONES[planned - 1] * OHMS, km);
  return {
    say,
    left: { title: "The fault, with an arc across the gap", chart: <LineView span={[-10, 172]} km={km} arc={arc} onMove={setKm} zones={zones.map((v, i) => ({ ...v, text: `zone ${i + 1}: ${i ? `after ${WAITS[i]}` : WAITS[i]}` }))} /> },
    right: { title: "The arc pushes the point sideways", chart: <ImpedancePlane z={z} arc={arc} zones={zones} tone={say.tone} /> },
    controls: (
      <>
        {slider}
        <Slider label="Arc" value={arc} {...ARC.controls.arc} shown={`${arc} Ω`} onChange={setArc} />
      </>
    ),
    goal: { text: "Make zone 1 miss a fault nearer than 80 km, with an arc of 10 Ω or less.", done: ARC.done({ km, arc }) },
    why: [
      ["An arc is pure resistance", "Z = x\\,z + R_{arc}", `${rect(seen(LINE.perKm, km))} becomes ${rect(z)}. The relay under-reaches: it acts as if the fault were further off`],
      ["How much arc fits in the circle", "|Z| < Z_{reach}\\cos(\\phi - \\theta_{line})", `at ${km} km, zone ${planned} can take up to ${z1(room)} Ω. The room is least near the end of the reach, where the circle closes`],
    ],
  };
}

const STEPS = [
  { id: "ratio", tab: "Ohms", q: "How can ohms tell distance?", intro: "The relay stands at one end and cannot see the fault. It can only measure the voltage and the current where it is.", use: useRatio },
  { id: "circle", tab: "The circle", q: "Is the fault on my line?", intro: "The relay trips when its reading falls inside a circle. This one is set to reach 80 km along a 100 km line.", use: useCircle },
  { id: "zones", tab: "Zones", q: "Why not reach the whole line?", intro: "No measurement is perfect. Here the relay reads every fault 10% nearer than it is, about the worst it is built for.", use: useZones },
  { id: "arc", tab: "The arc", q: "What can hide a real fault?", intro: "Most faults burn through air. That arc has resistance of its own, and it gets into the relay's reading.", use: useArc },
];

const NOTE = "These numbers are worked out in your browser and are unchecked. The line is fed from one end and nothing joins it on the way. Current from the far end would make an arc look bigger than it is. Many digital relays use a four-sided zone, which leaves more room for arcs.";

/** Distance protection: V ÷ I as distance, the mho circle, three zones, and arc resistance. */
export default function DistanceRelay({ onDone }) {
  return <Lesson steps={STEPS} note={NOTE} onDone={onDone} />;
}
