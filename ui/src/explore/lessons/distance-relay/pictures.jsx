import { useRef } from "react";
import { H, W, clamp, scale } from "../../kit/plot.js";
import { LINE } from "./cases.js";
import { circle, seen, size } from "./maths.js";
import "./distance.css";

const Y = 226; // height of the line in the drawing

/**
 * The line as it lies on the ground, with a fault that can be dragged. Distances in km from the relay.
 * read: where the relay believes the fault is, when that differs. volts: { relay, full } draws the voltage running out at the fault.
 * zones: [{ km, text, hit }] drawn as bars above the line. arc: ohms in the arc.
 */
export function LineView({ span, km, onMove, read = null, volts = null, amps = null, zones = [], arc = null }) {
  const svg = useRef(null);
  const x = scale(span[0], span[1], volts ? 96 : 34, W - 24);
  const move = (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse()).x;
    onMove(Math.round(scale(x(span[0]), x(span[1]), span[0], span[1])(p)));
  };
  const { length, next } = LINE;
  const fx = x(km);
  const tall = scale(0, 130, 0, 118);
  const side = fx > W - 60 ? "end" : km < 0 || fx < 40 ? "start" : "middle";
  return (
    <svg ref={svg} className="cx-chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`The line, with a fault ${km} km from the relay`}>
      {volts ? (
        <>
          <path className="ds-volts" d={`M${x(0)} ${Y}V${Y - tall(volts.relay)}L${fx} ${Y}Z`} />
          <path className="ds-volts-top" d={`M40 ${Y - tall(volts.full)}L${x(0)} ${Y - tall(volts.relay)}L${fx} ${Y}`} />
          <text className="cx-note is-strong" x={x(0) + 10} y={Math.min(Y - 48, Y - tall(volts.relay) - 8)}>{`${Math.round(volts.relay)} kV at the relay`}</text>
          <text className="ds-label" x={22} y={Y - tall(volts.full) - 12}>{`${Math.round(volts.full)} kV at the source`}</text>
          <circle className="ds-source" cx={40} cy={Y} r="17" />
          <path className="ds-wire" style={{ strokeWidth: 2 }} d={`M31 ${Y}q4.5 -10 9 0t9 0`} />
          <line className="ds-wire" x1={57} x2={x(0)} y1={Y} y2={Y} />
        </>
      ) : <line className="ds-wire is-next" x1={x(span[0])} x2={x(0)} y1={Y} y2={Y} />}
      <line className="ds-wire" x1={x(0)} x2={x(Math.min(length, span[1]))} y1={Y} y2={Y} />
      {span[1] > length ? <line className="ds-wire is-next" x1={x(length)} x2={x(Math.min(length + next, span[1]))} y1={Y} y2={Y} /> : null}
      {[0, length, length + next].filter((v) => v <= span[1]).map((v) => <line key={v} className="ds-bus" x1={x(v)} x2={x(v)} y1={Y - 17} y2={Y + 17} />)}
      <circle className="ds-relay" cx={x(0)} cy={Y} r="8" />
      <text className="cx-note is-strong" x={x(0)} y={Y + 38} textAnchor="middle">relay</text>
      <text className="ds-label" x={x(0)} y={Y + 55} textAnchor="middle">0 km</text>
      <text className="cx-note is-strong" x={Math.min(x(length), W - 34)} y={Y + 38} textAnchor="middle">far end</text>
      <text className="ds-label" x={Math.min(x(length), W - 34)} y={Y + 55} textAnchor="middle">{`${length} km`}</text>
      {span[1] - length > 20 ? <text className="ds-label" x={x((length + Math.min(length + next, span[1])) / 2) + 12} y={Y + 80} textAnchor="middle">next line</text> : null}
      {amps != null ? <text className="ds-label" x={x(0) + 34} y={Y + 80}>{`${(amps / 1000).toFixed(2)} kA flows to the fault →`}</text> : null}
      {zones.map((z, i) => {
        const y = 128 - i * 38;
        return (
          <g key={i}>
            <rect className={`ds-zone${z.hit ? " is-hit" : ""}`} x={x(0)} y={y} width={x(Math.min(z.km, span[1])) - x(0)} height="28" rx="4" />
            <text className="cx-note is-strong" x={x(0) + 10} y={y + 18}>{z.text}</text>
          </g>
        );
      })}
      {read != null && read !== km ? (
        <>
          <line className="cx-mark" x1={x(read)} x2={x(read)} y1={44} y2={Y} />
          <text className="cx-note is-strong" x={x(read) + (read < 40 ? -4 : 0)} y={30} textAnchor={read < 40 ? "start" : "middle"}>{`relay reads ${Math.round(read)} km`}</text>
        </>
      ) : null}
      <g
        className="cx-dot is-grab"
        transform={`translate(${fx} ${Y})`}
        tabIndex={0}
        role="button"
        aria-label={`Fault at ${km} km. Drag it or use the left and right arrow keys.`}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e)}
        onKeyDown={(e) => {
          const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!d) return;
          e.preventDefault();
          onMove(km + d);
        }}
      >
        <circle className="cx-halo" r="21" />
        <path className="ds-bolt" d="M4 -17L-9 3H-1L-5 17L9 -4H1Z" />
      </g>
      <text className="cx-note is-strong" x={fx + (side === "end" ? 22 : side === "start" ? -14 : 0)} y={Y - 27} textAnchor={side}>{arc ? `${km} km, ${arc} Ω arc` : km < 0 ? `fault: ${-km} km behind` : `fault: ${km} km`}</text>
    </svg>
  );
}

// Both axes share one scale, so circles stay round and the line keeps its true angle.
const PX = 3.15;
const O = { x: 168, y: 254 };
const at = ([r, x]) => [O.x + r * PX, O.y - x * PX];

/**
 * What the relay works out, as a point: resistance across, reactance up.
 * zones: [{ km, name, hit }] as mho circles; a one-letter name is drawn as a badge on its circle. ghost: where a perfect reading would land. arc: ohms pushing the point sideways.
 */
export function ImpedancePlane({ z, zones = [], ghost = null, arc = 0, reach = LINE.length + LINE.next, tone, label = null }) {
  const p = at(z);
  const end = at(seen(LINE.perKm, LINE.length));
  const far = at(seen(LINE.perKm, reach));
  const foot = at([z[0] - arc, z[1]]);
  return (
    <svg className="cx-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`The relay's reading: ${z[0].toFixed(1)} ohms resistance and ${z[1].toFixed(1)} ohms reactance`}>
      <line className="ds-axis" x1={48} x2={W - 14} y1={O.y} y2={O.y} />
      <line className="ds-axis" x1={O.x} x2={O.x} y1={16} y2={H - 30} />
      {[-30, 30, 60, 90].map((v) => <text key={v} className="cx-tick" x={at([v, 0])[0]} y={O.y + 17} textAnchor="middle">{v}</text>)}
      {[20, 40, 60].map((v) => <text key={v} className="cx-tick" x={O.x - 7} y={at([0, v])[1] + 4} textAnchor="end">{v}</text>)}
      <text className="cx-axis" x={W - 14} y={O.y + 36} textAnchor="end">resistance R (Ω)</text>
      <text className="cx-axis" x={O.x - 8} y={20} textAnchor="end">reactance X (Ω)</text>
      {[...zones].reverse().map((k) => {
        const { c, r } = circle(LINE.perKm, k.km * size(LINE.perKm));
        const [cx, cy] = at(c);
        return (
          <g key={k.name}>
            <circle className={`ds-zone${k.hit ? " is-hit" : ""}`} cx={cx} cy={cy} r={r * PX} />
            {k.name.length > 1 ? <text className="cx-note is-strong" x={cx - r * PX * 0.77 - 6} y={cy - r * PX * 0.64} textAnchor="end">{k.name}</text> : (
              <g transform={`translate(${cx - r * PX * 0.77} ${cy - r * PX * 0.64})`}>
                <circle className="ds-badge" r="9.5" />
                <text className="cx-note is-strong ds-digit" y="4.5" textAnchor="middle">{k.name}</text>
              </g>
            )}
          </g>
        );
      })}
      {reach > LINE.length ? <line className="ds-line is-next" x1={end[0]} y1={end[1]} x2={far[0]} y2={far[1]} /> : null}
      <line className="ds-line" x1={O.x} y1={O.y} x2={end[0]} y2={end[1]} />
      <line className="ds-tick" x1={end[0] - 8} x2={end[0] + 8} y1={end[1] + 2} y2={end[1] - 2} />
      {zones.length < 2 ? <text className="ds-label" x={end[0] + 14} y={end[1] - 2}>far end</text> : null}
      <circle className="ds-relay" cx={O.x} cy={O.y} r="6" />
      {ghost ? <circle className="ds-true" cx={at(ghost)[0]} cy={at(ghost)[1]} r="5.5" /> : null}
      {arc > 0 ? <line className="ds-arc" x1={foot[0]} x2={p[0]} y1={foot[1]} y2={p[1]} /> : null}
      <g className={`cx-dot is-${tone}`} transform={`translate(${clamp(p[0], 48, W - 20)} ${p[1]})`}>
        <circle className="cx-core" r="7" />
        {label ? <text className="cx-note is-strong" x="14" y="16">{label}</text> : null}
      </g>
    </svg>
  );
}
