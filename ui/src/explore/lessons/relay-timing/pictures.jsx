import { useRef } from "react";
import { H, M, W, clamp, sample, scale, ticks } from "../../kit/plot.js";
import { LineChart } from "../../kit/LineChart.jsx";
import { FEEDER } from "./cases.js";
import { tripTime } from "./maths.js";
import "./relay.css";

const Y = 176; // height of the line in the feeder drawing
const HOME = { a: 111, b: 302, busB: 276, from: 136, to: 262, on: 326, end: 484 };

function Town({ x, name, lit }) {
  return (
    <g>
      <line className={`rt-wire${lit ? "" : " is-dead"}`} x1={x} x2={x} y1={Y} y2={222} />
      <path className={`rt-house${lit ? "" : " is-dark"}`} d={`M${x - 20} 240L${x} 222L${x + 20} 240V268H${x - 20}Z`} />
      <rect className="rt-window" x={x - 6} y={246} width="12" height="12" />
      <text className="cx-note is-strong" x={x} y={290} textAnchor="middle">{name}</text>
      <text className="rt-label" x={x} y={307} textAnchor="middle">{lit ? "lights on" : "dark"}</text>
    </g>
  );
}

function Breaker({ x, name, text, state }) {
  return (
    <g>
      <line className="cx-mark" x1={x} x2={x} y1={96} y2={Y - 14} />
      <rect className={`rt-box is-${state}`} x={x - 11} y={Y - 11} width="22" height="22" rx="3" />
      <text className="cx-note is-strong" x={x} y={68} textAnchor="middle">{name}</text>
      <text className="rt-label" x={x} y={87} textAnchor="middle">{text}</text>
    </g>
  );
}

/**
 * The feeder: source, relay A, and (when b is given) relay B half way, with a fault that can be dragged.
 * a, b: { text, state } where state is "closed", "open" or "stuck". lit: which towns still have power.
 */
export function Feeder({ x, amps, onMove = null, a, b = null, lit }) {
  const svg = useRef(null);
  const { busB, end } = FEEDER;
  const px = (km) => {
    if (!b) return scale(0, end, HOME.from, HOME.end)(km);
    return km < busB ? scale(0, busB, HOME.from, HOME.to)(km) : scale(busB, end, HOME.on, HOME.end)(km);
  };
  const move = (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse()).x;
    const km = !b ? scale(HOME.from, HOME.end, 0, end)(p) : p < HOME.busB + 12 ? Math.min(busB - 0.25, scale(HOME.from, HOME.to, 0, busB)(p)) : Math.max(busB, scale(HOME.on, HOME.end, busB, end)(p));
    onMove(clamp(Math.round(km * 4) / 4, 0, end));
  };
  const fx = px(x);
  const live1 = a.state !== "open";
  const live2 = live1 && b?.state !== "open";
  const grab = onMove ? {
    tabIndex: 0,
    role: "button",
    "aria-label": `Fault, ${x} km from relay A. Drag it or use the left and right arrow keys.`,
    onPointerDown: (e) => { e.preventDefault(); e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e),
    onKeyDown: (e) => {
      const d = { ArrowLeft: -0.25, ArrowRight: 0.25 }[e.key];
      if (!d) return;
      e.preventDefault();
      onMove(clamp(x + d, 0, end));
    },
  } : {};
  const side = fx > W - 70 ? "end" : "middle";
  return (
    <svg ref={svg} className="cx-chart" viewBox={`0 0 ${W} ${H}`} role={onMove ? "group" : "img"} aria-label={`A feeder with ${b ? "two relays" : "one relay"} and a fault ${x} km along it`}>
      <line className="rt-wire" x1={40} x2={HOME.a} y1={Y} y2={Y} />
      <line className={`rt-wire${live1 ? "" : " is-dead"}`} x1={HOME.a} x2={b ? HOME.b : HOME.end} y1={Y} y2={Y} />
      {b ? <line className={`rt-wire${live2 ? "" : " is-dead"}`} x1={HOME.b} x2={HOME.end} y1={Y} y2={Y} /> : null}
      <circle className="rt-source" cx={40} cy={Y} r="19" />
      <path className="rt-wire" style={{ strokeWidth: 2 }} d={`M30 ${Y}q5 -11 10 0t10 0`} />
      <text className="rt-label" x={40} y={Y + 38} textAnchor="middle">source</text>
      <line className="rt-bus" x1={80} x2={80} y1={Y - 24} y2={Y + 24} />
      {b ? <line className="rt-bus" x1={HOME.busB} x2={HOME.busB} y1={Y - 24} y2={Y + 24} /> : null}
      {b ? <Town x={HOME.busB} name="Town 1" lit={lit[0]} /> : null}
      <Town x={HOME.end} name={b ? "Town 2" : "Town"} lit={lit[1]} />
      <Breaker x={HOME.a} name={b ? "Relay A" : "Relay"} {...a} />
      {b ? <Breaker x={HOME.b} name="Relay B" {...b} /> : null}
      <g className={onMove ? "cx-dot is-grab" : ""} transform={`translate(${fx} ${Y})`} {...grab}>
        {onMove ? <circle className="cx-halo" r="21" /> : null}
        <path className="rt-bolt" d="M4 -17L-9 3H-1L-5 17L9 -4H1Z" />
      </g>
      <text className="cx-note is-strong" x={fx + (side === "end" ? 24 : 0)} y={Y - 30} textAnchor={side}>{`fault: ${Math.round(amps / 10) * 10} A`}</text>
    </svg>
  );
}

const TICKS = [100, 300, 1000, 3000];
export const LOW = 1.6; // left end of the current axis, log10 of about 40 A
/** Trip time against current. curves: [{ relay, tone }]. The current axis is a log scale. */
export function RelayChart({ curves, yMax, ...rest }) {
  const lines = curves.map(({ relay, tone }) => ({ tone, points: sample((l) => Math.min(tripTime(relay, 10 ** l), yMax * 4), Math.log10(relay.pickup) + 0.002, 4, 200) }));
  return <LineChart x={[LOW, 4]} y={[0, yMax]} xLabel="fault current (A, log scale)" yLabel="trips after (s)" xTicks={TICKS.map(Math.log10)} fmtX={(v) => String(Math.round(10 ** v))} lines={lines} label="Trip time against fault current" {...rest} />;
}

const C = { x: 190, y: 166, r: 116 };
const on = (deg, r) => [C.x + r * Math.sin((deg * Math.PI) / 180), C.y - r * Math.cos((deg * Math.PI) / 180)];
const arc = (from, to, r) => { const [p, q] = [on(from, r), on(to, r)]; return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${q[0].toFixed(1)} ${q[1].toFixed(1)}`; };

/** The disc inside the relay: current turns it, the dial sets how far it must turn. */
export function Disc({ travel, speed, loadSpeed }) {
  const start = 200;
  const end = start + travel;
  return (
    <svg className="cx-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`The relay disc must turn ${Math.round(travel)} degrees. The fault turns it at ${Math.round(speed)} degrees a second.`}>
      <circle className="rt-disc" cx={C.x} cy={C.y} r={C.r} />
      <path className="rt-travel" d={arc(start, end, C.r)} />
      <line className="rt-arm" x1={C.x} y1={C.y} x2={on(start, C.r - 6)[0]} y2={on(start, C.r - 6)[1]} />
      <circle className="rt-hub" cx={C.x} cy={C.y} r="8" />
      <line className="rt-stop" x1={on(end, C.r - 15)[0]} y1={on(end, C.r - 15)[1]} x2={on(end, C.r + 13)[0]} y2={on(end, C.r + 13)[1]} />
      <text className="cx-note is-strong" x={C.x} y={C.y - 34} textAnchor="middle">{`${Math.round(travel)}° to turn`}</text>
      <text className="rt-label" x={C.x} y={C.y - 16} textAnchor="middle">set by the time dial</text>
      <text className="cx-note is-strong" x={334} y={112}>{`The fault turns it`}</text>
      <text className="rt-label" x={334} y={131}>{`${Math.round(speed)}° every second`}</text>
      <text className="cx-note is-strong" x={334} y={176}>The busiest load</text>
      <text className="rt-label" x={334} y={195}>{loadSpeed > 0 ? (loadSpeed < 1 ? "just creeps it round" : `turns it ${Math.round(loadSpeed)}° a second`) : "leaves it still"}</text>
      <line className="rt-stop" x1={334} x2={334} y1={226} y2={248} />
      <text className="rt-label" x={346} y={242}>trip contact</text>
    </svg>
  );
}

/** Both relays counting on one clock. need: the gap to leave after relay B. */
export function Race({ r, need, coast, end = 1.3 }) {
  const x = scale(0, end, M.l + 26, W - M.r);
  const bar = (from, to, y, cls) => (to > from ? <rect className={cls} x={x(from)} y={y} width={x(Math.min(to, end)) - x(from)} height="26" /> : null);
  const row = (name, t, trips, y, tone) => (
    <g>
      <text className="cx-note is-strong" x={M.l + 14} y={y + 18} textAnchor="end">{name}</text>
      {bar(0, Math.min(t, r.stop), y, `rt-count is-${tone}`)}
      {bar(r.stop, Math.min(t, r.stop + coast), y, `rt-count rt-coast is-${tone}`)}
      <circle className={`rt-pin${trips ? " is-hit" : ""}`} cx={x(t)} cy={y + 13} r="7" />
      <text className="cx-note is-strong" x={x(t) + (t > 0.95 ? -12 : 12)} y={y + 18} textAnchor={t > 0.95 ? "end" : "start"}>{`${trips ? "trips" : "would trip"} at ${t.toFixed(2)} s`}</text>
    </g>
  );
  return (
    <svg className="cx-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Relay B trips at ${r.tB.toFixed(2)} seconds and relay A at ${r.tA.toFixed(2)} seconds`}>
      <rect className="rt-need" x={x(r.tB)} y={44} width={x(r.tB + need) - x(r.tB)} height={204} />
      <text className="rt-label" x={x(r.tB + need / 2)} y={38} textAnchor="middle">{`room to leave: ${need} s`}</text>
      {ticks(0, 1.2, 6).map((v) => <g key={v}><line className="cx-grid" x1={x(v)} x2={x(v)} y1={248} y2={254} /><text className="cx-tick" x={x(v)} y={270} textAnchor="middle">{v}</text></g>)}
      <line className="cx-grid" x1={x(0)} x2={x(end)} y1={248} y2={248} />
      <text className="cx-axis" x={W - M.r} y={290} textAnchor="end">time since the fault (s)</text>
      {row("B", r.tB, r.tripB, 78, "second")}
      {row("A", r.tA, r.tripA, 158, r.tripA ? "bad" : "good")}
      <line className="cx-mark" x1={x(r.stop)} x2={x(r.stop)} y1={62} y2={248} />
      <text className="cx-note" x={x(r.stop) + 5} y={236}>{`current stops at ${r.stop.toFixed(2)} s`}</text>
    </svg>
  );
}
