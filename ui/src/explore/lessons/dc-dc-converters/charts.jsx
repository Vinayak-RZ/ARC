import { Circuit, Part } from "../firing-angle/circuit.jsx";

const TOP = 80;
const LOW = 260;
const MID = 170;
const LOOP = [[70, TOP], [470, TOP], [470, LOW], [70, LOW], [70, TOP]];

/** Steps down: the switch is in series with the source, the inductor feeds the load all the time. */
export function BuckCircuit({ closed }) {
  const live = closed
    ? { pts: LOOP, arrows: [[110, TOP, 0], [375, TOP, 0], [470, 225, 90], [320, LOW, 180], [155, LOW, 180]] }
    : { pts: [[240, LOW], [240, TOP], [470, TOP], [470, LOW], [240, LOW]], arrows: [[240, 125, -90], [375, TOP, 0], [470, 225, 90], [320, LOW, 180]] };
  return (
    <Circuit label={`Buck converter with the switch ${closed ? "closed" : "open"}`} wires={[LOOP, [[240, TOP], [240, LOW]], [[400, TOP], [400, LOW]]]} live={[live]} nodes={[[240, TOP], [240, LOW], [400, TOP], [400, LOW]]}>
      <Part kind="battery" x={70} y={MID} turn={-90} on={closed} name="12 V" side={[22, 5]} />
      <Part kind="switch" x={165} y={TOP} on={closed} name="switch" note={closed ? "closed" : "open"} side={[0, -44]} anchor="middle" />
      <Part kind="diode" x={240} y={MID} turn={-90} on={!closed} name="diode" note={closed ? "off" : "on"} side={[18, 0]} />
      <Part kind="coil" x={320} y={TOP} on name="inductor" side={[0, -20]} anchor="middle" />
      <Part kind="capacitor" x={400} y={MID} turn={90} />
      <Part kind="resistor" x={470} y={MID} turn={90} on name="load" side={[-16, 5]} anchor="end" />
      <text className="pe-state" x={270} y={302} textAnchor="middle">{closed ? "The source pushes current through the inductor" : "The inductor keeps the current going by itself"}</text>
    </Circuit>
  );
}

/** Steps up: the switch shorts the inductor to the return wire, then lets go. */
export function BoostCircuit({ closed }) {
  const live = closed
    ? [
        { pts: [[70, LOW], [70, TOP], [240, TOP], [240, LOW], [70, LOW]], arrows: [[105, TOP, 0], [240, 125, 90], [155, LOW, 180]] },
        { pts: [[400, LOW], [400, TOP], [470, TOP], [470, LOW], [400, LOW]], arrows: [[437, TOP, 0], [470, 225, 90], [433, LOW, 180]] },
      ]
    : [{ pts: LOOP, arrows: [[105, TOP, 0], [270, TOP, 0], [437, TOP, 0], [470, 225, 90], [320, LOW, 180], [155, LOW, 180]] }];
  return (
    <Circuit label={`Boost converter with the switch ${closed ? "closed" : "open"}`} wires={[LOOP, [[240, TOP], [240, LOW]], [[400, TOP], [400, LOW]]]} live={live} nodes={[[240, TOP], [240, LOW], [400, TOP], [400, LOW]]}>
      <Part kind="battery" x={70} y={MID} turn={-90} on name="12 V" side={[22, 5]} />
      <Part kind="coil" x={165} y={TOP} on name="inductor" side={[0, -20]} anchor="middle" />
      <Part kind="switch" x={240} y={MID} turn={90} on={closed} name="switch" note={closed ? "closed" : "open"} side={[22, 0]} />
      <Part kind="diode" x={320} y={TOP} on={!closed} name="diode" note={closed ? "off" : "on"} side={[0, -40]} anchor="middle" />
      <Part kind="capacitor" x={400} y={MID} turn={90} on={closed} />
      <Part kind="resistor" x={470} y={MID} turn={90} on name="load" side={[-16, 5]} anchor="end" />
      <text className="pe-state" x={270} y={302} textAnchor="middle">{closed ? "The inductor fills up; the capacitor feeds the load" : "The inductor and the source push together"}</text>
    </Circuit>
  );
}
