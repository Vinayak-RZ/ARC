import { LineChart } from "../../kit/LineChart.jsx";
import { M, W, clamp, scale } from "../../kit/plot.js";
import { Circuit, Part } from "./circuit.jsx";
import { VM, firstPairOn, pieces, supply } from "./maths.js";

const DEG = [0, 90, 180, 270, 360];
const deg = (v) => `${v}°`;
const GHOST = { points: pieces([[0, 360, supply]]), tone: "ghost" };
const ZERO = { points: [[0, 0], [360, 0]], tone: "ghost" };

/** Bars under a waveform: which device carries the current, on the same x scale. */
export function DeviceBars({ rows, at = null }) {
  const x = scale(0, 360, M.l, W - M.r);
  const h = rows.length * 24 + 4;
  return (
    <svg className="cx-chart" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={rows.map((r) => `${r.name} conducts ${r.spans.length ? r.spans.map(([a, b]) => `${Math.round(a)}° to ${Math.round(b)}°`).join(" and ") : "never"}`).join("; ")}>
      {rows.map((r, i) => (
        <g key={r.name} transform={`translate(0 ${i * 24 + 2})`}>
          <text className="cx-tick" x={M.l - 8} y="14" textAnchor="end">{r.name}</text>
          <rect className="pe-lane" x={M.l} width={W - M.r - M.l} height="19" rx="3" />
          {r.spans.map(([a, b]) => (
            <g key={a}>
              <rect className="pe-bar" x={x(a)} width={Math.max(0, x(b) - x(a))} height="19" rx="3" />
              {b - a > 34 ? <text className="pe-bar-text" x={(x(a) + x(b)) / 2} y="14" textAnchor="middle">on</text> : null}
            </g>
          ))}
        </g>
      ))}
      {at != null ? <line className="cx-mark" x1={x(at)} x2={x(at)} y1="0" y2={h} /> : null}
    </svg>
  );
}

/** The supply in grey, the output in blue, area above zero in blue and below zero in red, and the average dashed. */
export function OutputWave({ out, average, fires, at, value, onMove, rows }) {
  const wave = pieces(out);
  return (
    <>
      <LineChart
        x={[0, 360]} y={[-400, 400]} xTicks={DEG} yTicks={[-400, -200, 0, 200, 400]} fmtX={deg} yLabel="volts" xLabel="angle through one supply cycle (20 ms)"
        lines={[ZERO, GHOST, { points: wave }]}
        areas={[{ points: wave.map(([x, v]) => [x, Math.max(0, v)]) }, { points: wave.map(([x, v]) => [x, Math.min(0, v)]), tone: "bad" }]}
        marks={[...fires.map((x) => ({ x, label: "fire" })), { y: average, label: `average ${average < -0.5 ? "−" : ""}${Math.abs(average).toFixed(0)} V` }]}
        dots={onMove ? [{ x: at, y: value, label: `${Math.round(at)}°`, onMove: (x) => onMove(clamp(x, 0, 359)) }] : []}
        label="Supply voltage and output voltage over one cycle"
      />
      <DeviceBars rows={rows} at={onMove ? at : null} />
    </>
  );
}

export function LoadCurrent({ points, stop }) {
  return (
    <LineChart
      x={[0, 360]} y={[0, 35]} xTicks={DEG} yTicks={[0, 10, 20, 30]} fmtX={deg} yLabel="amps" xLabel="angle through one supply cycle (20 ms)"
      bands={stop > 181 ? [{ from: 180, to: stop, label: stop > 215 ? "supply is negative" : null }] : []}
      lines={[{ points, tone: "second" }]}
      marks={[{ x: stop, label: "stops" }]}
      label="Load current over one cycle"
    />
  );
}

const SAYS = { waiting: "Blocking: it waits for the gate pulse", on: "Conducting", reverse: "Blocking: the supply is reversed" };

/** One thyristor between the supply and a resistor. */
export function OneThyristor({ state }) {
  const on = state === "on";
  const loop = [[90, 165], [90, 70], [430, 70], [430, 260], [90, 260], [90, 165]];
  return (
    <Circuit label={`Supply, thyristor and resistor in a loop. ${SAYS[state]}.`} wires={[loop]} live={on ? [{ pts: loop, arrows: [[165, 70, 0], [365, 70, 0], [430, 230, 90], [260, 260, 180]] }] : []}>
      <Part kind="ac" x={90} y={165} turn={-90} on={on} name="230 V" note="supply" side={[30, 0]} />
      <Part kind="thyristor" x={260} y={70} on={on} name="thyristor" note={on ? "on" : "off"} side={[0, -40]} anchor="middle" />
      <Part kind="resistor" x={430} y={165} turn={90} on={on} name="load" side={[-22, 5]} anchor="end" />
      <text className="pe-state" x={260} y={308} textAnchor="middle">{SAYS[state]}</text>
    </Circuit>
  );
}

const RAILS = [
  [[180, 60], [450, 60], [450, 270], [180, 270]], [[180, 60], [180, 270]], [[340, 60], [340, 270]], [[180, 165], [340, 165]],
];
const PAIR_12 = { pts: [[340, 165], [180, 165], [180, 60], [450, 60], [450, 270], [340, 270], [340, 165]], arrows: [[210, 165, 180], [395, 60, 0], [450, 232, 90], [395, 270, 180]] };
const PAIR_34 = { pts: [[180, 165], [340, 165], [340, 60], [450, 60], [450, 270], [180, 270], [180, 165]], arrows: [[310, 165, 0], [395, 60, 0], [450, 232, 90], [395, 270, 180]] };

/** Four thyristors around the supply, with the conducting pair lit. `machine` draws a DC machine as the load. */
export function Bridge({ at, a, machine = null }) {
  const first = firstPairOn(at, a);
  const T = (name, x, y, on) => <Part kind="thyristor" x={x} y={y} turn={-90} on={on} name={name} note={on ? "on" : "off"} side={[x < 260 ? -20 : 26, -2]} anchor={x < 260 ? "end" : "start"} />;
  return (
    <Circuit label={`Bridge of four thyristors. ${first ? "T1 and T2" : "T3 and T4"} are conducting.`} wires={RAILS} live={[first ? PAIR_12 : PAIR_34]} nodes={[[180, 165], [340, 165], [340, 60], [340, 270]]}>
      <Part kind="ac" x={260} y={165} on name="supply" side={[0, 38]} anchor="middle" />
      {T("T1", 180, 112, first)}{T("T3", 340, 112, !first)}{T("T4", 180, 218, !first)}{T("T2", 340, 218, first)}
      <Part kind={machine ? "machine" : "resistor"} x={450} y={165} turn={90} on name={machine ? null : "load"} side={[-22, 5]} anchor="end" />
      {machine ? <text className="cx-note is-strong" x={450} y={170} textAnchor="middle">M</text> : null}
      <text className="pe-state" x={260} y={30} textAnchor="middle">{machine || `${first ? "T1 and T2" : "T3 and T4"} carry the current`}</text>
      <text className="cx-note" x={260} y={308} textAnchor="middle">{`At ${Math.round(at)}° the supply is ${supply(at) < -0.5 ? "−" : ""}${Math.abs(supply(at)).toFixed(0)} V (peak ${VM.toFixed(0)} V)`}</text>
    </Circuit>
  );
}
