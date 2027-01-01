import { brief } from "../bench/fields.js";
import { size, waves } from "./sim.js";

const LEFT = 70, RIGHT = 590, SPAN = 2; // wavelengths of line on screen
const MID = 120, UNIT = 48; // a wave of height 1
const x = (d) => RIGHT - (d / SPAN) * (RIGHT - LEFT);

/** The line with its voltage moving along it. Source on the left, load on the right. `phase` in radians. */
export function Line({ p, s, phase, parts }) {
  const c = Math.cos(phase), n = Math.sin(phase);
  const at = (z) => z[0] * c - z[1] * n; // the real part of z turned by the phase
  const total = [], out = [], home = [], high = [], low = [];
  for (let k = 0; k <= 320; k += 1) {
    const d = (SPAN * k) / 320;
    const w = waves(p, s, d);
    const sum = [w.out[0] + w.home[0], w.out[1] + w.home[1]];
    const px = x(d).toFixed(1);
    total.push(`${px} ${(MID - UNIT * at(sum)).toFixed(1)}`);
    out.push(`${px} ${(MID - UNIT * at(w.out)).toFixed(1)}`);
    home.push(`${px} ${(MID - UNIT * at(w.home)).toFixed(1)}`);
    high.push(`${px} ${(MID - UNIT * size(sum)).toFixed(1)}`);
    low.push(`${px} ${(MID + UNIT * size(sum)).toFixed(1)}`);
  }
  const path = (pts) => `M${pts.join("L")}`;
  const stubX = x(p.at);
  return (
    <svg className="cp-circuit ln-line" viewBox="0 0 660 270" role="img" aria-label={`Voltage along the line, standing wave ratio ${Number.isFinite(s.vswr) ? s.vswr.toFixed(2) : "infinite"}`}>
      <path className="ln-envelope" d={`${path(high)}L${[...low].reverse().join("L")}Z`} />
      <path className="cp-wire ln-axis" d={`M${LEFT} ${MID}H${RIGHT}`} />
      {parts ? <><path className="ln-out" d={path(out)} /><path className="ln-home" d={path(home)} /></> : null}
      <path className="ln-total" d={path(total)} />
      <circle className="cp-source" cx={LEFT - 30} cy={MID} r="26" /><path className="cp-filament" style={{ stroke: "var(--on)" }} d={`M${LEFT - 46} ${MID}q8 -18 16 0t16 0`} />
      <rect className="cp-tank" x={RIGHT} y={MID - 34} width="56" height="68" rx="8" />
      <text className="cp-value" x={RIGHT + 28} y={MID - 4} textAnchor="middle">{brief(p.r, "Ω")}</text>
      <text className="cp-value" x={RIGHT + 28} y={MID + 18} textAnchor="middle">{p.x < 0 ? "−" : "+"}j{Math.abs(p.x)}</text>
      {p.stub ? (
        <g>
          <path className="cp-wire is-live" d={`M${stubX} ${MID}V${188 + 150 * p.length}M${stubX - 14} ${188 + 150 * p.length}H${stubX + 14}`} />
          <circle className="cp-dot" cx={stubX} cy={MID} r="6" />
          <text className="cp-name" x={stubX} y="200" textAnchor={stubX > 500 ? "end" : "start"} dx={stubX > 500 ? -18 : 18}>stub</text>
        </g>
      ) : null}
      <text className="cp-value" x={LEFT} y="20">{parts ? "thick: total · thin: going · dashed: coming back" : ""}</text>
    </svg>
  );
}

const R = 100, C = 110;
/** Where the reflection is on the Smith chart: the middle is a perfect match. */
export function Chart({ load, seen, stub }) {
  const dot = (g) => [C + R * g[0], C - R * g[1]];
  const [lx, ly] = dot(load), [sx, sy] = dot(seen);
  return (
    <svg className="ln-chart" viewBox="0 0 220 220" role="img" aria-label={`Smith chart, ${(100 * size(seen)).toFixed(0)} percent of the voltage comes back`}>
      <clipPath id="ln-disc"><circle cx={C} cy={C} r={R} /></clipPath>
      <g clipPath="url(#ln-disc)">
        {[0.5, 1, 2].map((r) => <circle key={r} className="ln-grid" cx={C + (R * r) / (1 + r)} cy={C} r={R / (1 + r)} />)}
        {[0.5, 1, 2, -0.5, -1, -2].map((v) => <circle key={v} className="ln-grid" cx={C + R} cy={C - R / v} r={R / Math.abs(v)} />)}
        <path className="ln-grid" d={`M${C - R} ${C}H${C + R}`} />
      </g>
      <circle className="ln-rim" cx={C} cy={C} r={R} />
      <circle className="ln-goal" cx={C} cy={C} r={R * 0.1} />
      {stub ? <circle className="ln-was" cx={lx} cy={ly} r="7" /> : null}
      <circle className="ln-dot" cx={sx} cy={sy} r="9" />
    </svg>
  );
}
