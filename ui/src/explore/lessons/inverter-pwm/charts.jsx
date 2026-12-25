import { H, M, W, scale, ticks, toPath } from "../../kit/plot.js";
import { Circuit, Part } from "../firing-angle/circuit.jsx";
import { passes } from "./maths.js";

const WIRES = [[[60, 165], [60, 60], [380, 60], [380, 270], [60, 270], [60, 165]], [[180, 60], [180, 270]], [[180, 165], [380, 165]]];
const FORWARD = { pts: [[60, 165], [60, 60], [180, 60], [180, 165], [380, 165], [380, 270], [60, 270], [60, 165]], arrows: [[120, 60, 0], [222, 165, 0], [345, 165, 0], [280, 270, 180]] };
const BACK = { pts: [[60, 165], [60, 60], [380, 60], [380, 165], [180, 165], [180, 270], [60, 270], [60, 165]], arrows: [[280, 60, 0], [345, 165, 180], [222, 165, 180], [120, 270, 180]] };

/** Four switches around the load. `forward`: S1 and S4 closed, otherwise S2 and S3. */
export function FourSwitches({ forward }) {
  const S = (name, x, y, on) => <Part kind="switch" x={x} y={y} turn={90} on={on} name={name} note={on ? "closed" : "open"} side={[x < 260 ? -14 : 22, 0]} anchor={x < 260 ? "end" : "start"} />;
  return (
    <Circuit label={`Four switches around a load. ${forward ? "S1 and S4" : "S2 and S3"} are closed.`} wires={WIRES} live={[forward ? FORWARD : BACK]} nodes={[[180, 60], [180, 270], [180, 165], [380, 165]]}>
      <Part kind="battery" x={60} y={165} turn={-90} on name="400 V" side={[20, 5]} />
      {S("S1", 180, 112, forward)}{S("S2", 180, 218, !forward)}{S("S3", 380, 112, !forward)}{S("S4", 380, 218, forward)}
      <Part kind="resistor" x={280} y={165} on name="load" side={[0, -18]} anchor="middle" />
      <text className="cx-note is-strong" x={205} y={150} textAnchor="middle">{forward ? "+" : "−"}</text>
      <text className="cx-note is-strong" x={355} y={150} textAnchor="middle">{forward ? "−" : "+"}</text>
      <text className="pe-state" x={280} y={308} textAnchor="middle">{`Current goes through the load ${forward ? "left to right" : "right to left"}`}</text>
    </Circuit>
  );
}

/** Size of each wave in the output, before (outline) and after (solid) the filter, with the filter's own curve over them. */
export function WaveSizes({ sizes, f, corner, top, tone }) {
  const x = scale(0, top, M.l, W - M.r);
  const y = scale(0, 1.2, H - M.b, M.t);
  const wide = Math.max(3, Math.min(16, (x(f) - x(0)) * 0.7));
  const curve = Array.from({ length: 200 }, (_, i) => (top * i) / 199).map((hz) => [x(hz), y(passes(hz, corner))]);
  const bars = sizes.map((v, h) => ({ h, hz: h * f, before: v / sizes[1], after: (v / sizes[1]) * passes(h * f, corner) })).filter((b) => b.h && b.hz < top && b.before > 0.004);
  return (
    <svg className="cx-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Size of each wave in the output against its frequency, before and after the filter">
      {ticks(0, 1.2, 5).map((v) => <g key={v}><line className="cx-grid" x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} /><text className="cx-tick" x={M.l - 8} y={y(v) + 4} textAnchor="end">{`${Math.round(v * 100)}%`}</text></g>)}
      {ticks(0, top, 6).map((v) => <text key={v} className="cx-tick" x={x(v)} y={H - M.b + 18} textAnchor="middle">{v}</text>)}
      {bars.map((b) => (
        <g key={b.h}>
          <rect className="pw-before" x={x(b.hz) - wide / 2} width={wide} y={y(b.before)} height={y(0) - y(b.before)} />
          <rect className={`pw-after${b.h > 1 ? " is-unwanted" : ""}`} x={x(b.hz) - wide / 2} width={wide} y={y(b.after)} height={y(0) - y(b.after)} />
        </g>
      ))}
      <path className={`cx-ghost is-${tone}`} d={toPath(curve)} />
      <text className="cx-axis" x={M.l + 6} y={M.t + 11}>size</text>
      <text className="cx-axis" x={W - M.r} y={H - 4} textAnchor="end">frequency (Hz)</text>
      <text className="cx-note is-strong" x={x(f) + wide / 2 + 5} y={y(1) - 5}>wanted</text>
    </svg>
  );
}
