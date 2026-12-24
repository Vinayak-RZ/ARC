import { H, M, W, clamp, sample, scale, toPath } from "../../kit/plot.js";
import { deg, rad } from "./maths.js";
import "./rotor.css";

const C = { x: 172, y: 168, ring: 128, r: 98 };
const at = (d, r) => [C.x + r * Math.sin(rad(d)), C.y - r * Math.cos(rad(d))];
const p2 = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
const sector = (from, to, r) => `M${C.x} ${C.y}L${p2(at(from, r))}A${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} 1 ${p2(at(to, r))}Z`;

function Bar({ x, value, name, tone }) {
  const y = scale(0, 2, 280, 70);
  const v = clamp(value, 0, 2);
  return (
    <g>
      <rect className="rs-well" x={x} y={y(2)} width="40" height={y(0) - y(2)} rx="3" />
      <rect className={`rs-bar is-${tone}`} x={x} y={y(v)} width="40" height={y(0) - y(v)} />
      <text className="cx-note is-strong" x={x + 20} y={y(v) - 8} textAnchor="middle">{value.toFixed(2)}</text>
      <text className="rs-label" x={x + 20} y={300} textAnchor="middle">{name}</text>
    </g>
  );
}

/**
 * The rotor seen from its end, riding along with the grid. Angles in degrees, clockwise is ahead.
 * start: steady lead, drawn faint. band: false while the fault cuts the pull. swept: shade from start to angle.
 */
export function Rotor({ angle, start = null, lost = false, band = true, steam, pull, label }) {
  const tip = at(angle, C.r);
  const grid = at(0, C.ring - 9);
  const tone = lost ? "bad" : "good";
  return (
    <svg className="cx-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}. The rotor is ${Math.round(angle)} degrees ahead of the grid. Steam puts in ${steam.toFixed(2)}, the grid takes ${pull.toFixed(2)}.`}>
      <circle className="rs-stator" cx={C.x} cy={C.y} r={C.ring} />
      {start != null && Math.abs(angle - start) > 0.5 ? <path className={`cx-area is-${tone}`} d={sector(Math.min(start, angle), Math.min(Math.max(start, angle), Math.min(start, angle) + 359), C.r + 6)} /> : null}
      <line className="cx-mark" x1={C.x} y1={C.y} x2={grid[0]} y2={grid[1]} />
      {start != null ? <line className="rs-ghost" x1={C.x} y1={C.y} x2={at(start, C.r)[0]} y2={at(start, C.r)[1]} /> : null}
      <g transform={`rotate(${angle.toFixed(2)} ${C.x} ${C.y})`}>
        <rect className={`rs-rotor is-${tone}`} x={C.x - 19} y={C.y - C.r} width="38" height={2 * C.r} rx="13" />
        <line className="rs-axis" x1={C.x} y1={C.y} x2={C.x} y2={C.y - C.r + 12} />
      </g>
      <circle className="rs-hub" cx={C.x} cy={C.y} r="6" />
      {band ? <line className="rs-band" x1={grid[0]} y1={grid[1]} x2={tip[0]} y2={tip[1]} /> : null}
      <circle className="rs-pin" cx={grid[0]} cy={grid[1]} r="6" />
      <circle className={`rs-pin is-${tone}`} cx={tip[0]} cy={tip[1]} r="6" />
      <text className="rs-label" x={C.x} y={26} textAnchor="middle">grid</text>
      <text className="cx-note is-strong" x={C.x} y={H - 8} textAnchor="middle">{label}</text>
      <Bar x={366} value={steam} name="steam in" tone="second" />
      <Bar x={438} value={pull} name="power out" tone={tone} />
    </svg>
  );
}

/**
 * Power out against rotor angle, with the energy gained and the energy given back.
 * m: machine. area: result of areas(). now: [degrees, power] of the rotor at this moment. ghost: draw the curve from before the fault.
 */
export function PowerAngle({ m, area = null, now, lost = false, ghost = false, limit = null, notes = true }) {
  const x = scale(0, 180, M.l, W - M.r);
  const y = scale(0, 2.2, H - M.b, M.t);
  const peak = m.Ppost ?? m.Pmax;
  const curve = (p, a, b) => sample((d) => p * Math.sin(rad(d)), a, b, 90);
  const draw = (pts) => toPath(pts.map((p) => [x(p[0]), y(p[1])]));
  const tone = lost ? "bad" : "good";
  let gained = null;
  let given = null;
  let marks = null;
  if (area) {
    const [d0, dc, turn, end] = [Math.asin(m.Pm / m.Pmax), area.clear, area.turn, area.peak ?? area.last].map(deg);
    gained = `${draw([[d0, m.Pm], [d0, 0], [dc, 0], ...(turn > dc ? curve(peak, dc, turn) : []), [turn, m.Pm]])}Z`;
    given = end > turn ? `${draw([[turn, m.Pm], ...curve(peak, turn, end), [end, m.Pm]])}Z` : null;
    marks = { d0, dc, turn, end };
  }
  return (
    <svg className="cx-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Power out of the generator against rotor angle">
      {[0, 0.5, 1, 1.5, 2].map((v) => <g key={v}><line className="cx-grid" x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} /><text className="cx-tick" x={M.l - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
      {[0, 30, 60, 90, 120, 150, 180].map((v) => <text key={v} className="cx-tick" x={x(v)} y={H - M.b + 18} textAnchor="middle">{`${v}°`}</text>)}
      <text className="cx-axis" x={W - M.r} y={H - 4} textAnchor="end">rotor angle ahead of the grid</text>
      <text className="cx-axis" x={M.l + 6} y={M.t + 11}>power (× rating)</text>
      {gained ? <path className="cx-area is-second rs-area" d={gained} /> : null}
      {given ? <path className={`cx-area is-${tone} rs-area`} d={given} /> : null}
      {ghost ? <path className="cx-ghost" d={draw(curve(m.Pmax, 0, 180))} /> : null}
      <path className="cx-line is-good" d={draw(curve(peak, 0, 180))} />
      <line className="rs-steam" x1={M.l} x2={W - M.r} y1={y(m.Pm)} y2={y(m.Pm)} />
      <text className="cx-note" x={M.l + 6} y={y(m.Pm) + (m.Pm > 1.7 ? 17 : -7)}>steam in</text>
      {limit != null ? <><line className="cx-mark" x1={x(limit)} x2={x(limit)} y1={y(0)} y2={y(m.Pm)} /><text className="cx-note" x={x(limit) - (limit > 155 ? 6 : 0)} y={y(0) - 8} textAnchor={limit > 155 ? "end" : "middle"}>no return</text></> : null}
      {marks && notes && marks.dc - marks.d0 > 17 ? <text className="cx-note is-strong" x={x((marks.d0 + marks.dc) / 2)} y={y(m.Pm / 2) + 5} textAnchor="middle">gained</text> : null}
      {marks && notes && given && marks.end - marks.turn > 26 ? <text className="cx-note is-strong" x={x(marks.turn + 0.46 * (marks.end - marks.turn))} y={y((m.Pm + peak * Math.sin(rad((marks.turn + marks.end) / 2))) / 2) + 5} textAnchor="middle">given back</text> : null}
      {now ? <g className={`cx-dot is-${tone}`} transform={`translate(${x(clamp(now[0], 0, 180))} ${y(clamp(now[1], 0, 2.2))})`}><circle className="cx-core" r="6.5" /></g> : null}
    </svg>
  );
}
