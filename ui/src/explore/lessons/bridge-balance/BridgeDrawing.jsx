import { clamp } from "../../kit/plot.js";

const N = { top: [260, 22], left: [112, 158], right: [408, 158], bottom: [260, 294] };

function Arm({ from, to, name, value, mystery, turned }) {
  const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
  const outward = mid[0] < 260 ? -1 : 1;
  return (
    <g>
      <line className="cx-wire" x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />
      <rect className={`cx-part${mystery ? " is-mystery" : ""}${turned ? " is-turned" : ""}`} x={-28} y={-11} width="56" height="22" rx="4" transform={`translate(${mid}) rotate(${angle})`} />
      <text className="cx-note is-strong" x={mid[0] + outward * 30} y={mid[1] + (mid[1] < 158 ? -14 : 18)} textAnchor={outward < 0 ? "end" : "start"}>{name}</text>
      <text className="cx-note" x={mid[0] + outward * 30} y={mid[1] + (mid[1] < 158 ? 2 : 34)} textAnchor={outward < 0 ? "end" : "start"}>{value}</text>
    </g>
  );
}

/** The bridge as it is drawn in the lab, with a live needle. `needle` runs from -1 to 1; 0 is balance. */
export function BridgeDrawing({ arms, needle, supply, label }) {
  const swing = clamp(needle, -1, 1) * 52;
  const zero = Math.abs(needle) < 0.004;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={label}>
      <path className="cx-wire" d={`M${N.top} V8 H28 V140 M28 176 V322 H260 V${N.bottom[1]}`} />
      <circle className="cx-part" cx="28" cy="158" r="18" />
      <text className="cx-note is-strong" x="28" y="163" textAnchor="middle">{supply.ac ? "~" : "V"}</text>
      {supply.text.split(", ").map((t, i, all) => <text key={t} className="cx-note" x="52" y={163 + (i - (all.length - 1) / 2) * 16}>{t}</text>)}
      <Arm from={N.top} to={N.left} {...arms.a} />
      <Arm from={N.top} to={N.right} {...arms.b} />
      <Arm from={N.left} to={N.bottom} {...arms.c} />
      <Arm from={N.right} to={N.bottom} {...arms.d} />
      <line className="cx-wire" x1={N.left[0]} y1="158" x2="206" y2="158" />
      <line className="cx-wire" x1="314" y1="158" x2={N.right[0]} y2="158" />
      <circle className="cx-meter" cx="260" cy="158" r="54" />
      <path className="cx-meter-scale" d="M222 142 A41 41 0 0 1 298 142" />
      <line className="cx-meter-zero" x1="260" y1="113" x2="260" y2="123" />
      <line className={`cx-needle${zero ? " is-zero" : ""}`} x1="260" y1="180" x2="260" y2="126" transform={`rotate(${swing} 260 180)`} />
      <circle className="cx-needle-pin" cx="260" cy="180" r="4" />
      <text className="cx-note is-strong" x="260" y="203" textAnchor="middle">{zero ? "zero" : ""}</text>
      {[N.top, N.left, N.right, N.bottom].map((n) => <circle key={n} className="cx-joint" cx={n[0]} cy={n[1]} r="4" />)}
    </svg>
  );
}

/** Two columns whose heights are the voltages the detector compares. */
export function TwoColumns({ left, right, full }) {
  const h = (v) => (v / full) * 230;
  const base = 282;
  const same = Math.abs(left - right) < full * 0.0008;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Left side ${left.toFixed(2)} volts, right side ${right.toFixed(2)} volts`}>
      {[0, 0.5, 1].map((f) => <g key={f}><line className="cx-grid" x1="60" x2="500" y1={base - 230 * f} y2={base - 230 * f} /><text className="cx-tick" x="52" y={base - 230 * f + 4} textAnchor="end">{(full * f).toFixed(0)} V</text></g>)}
      <rect className="cx-column" x="120" width="110" y={base - h(left)} height={h(left)} rx="3" />
      <rect className="cx-column is-mystery" x="330" width="110" y={base - h(right)} height={h(right)} rx="3" />
      <line className={same ? "cx-level is-same" : "cx-level"} x1="230" x2="330" y1={base - h(left)} y2={base - h(right)} />
      <text className="cx-note is-strong" x="175" y={base - h(left) - 9} textAnchor="middle">{left.toFixed(2)} V</text>
      <text className="cx-note is-strong" x="385" y={base - h(right) - 9} textAnchor="middle">{right.toFixed(2)} V</text>
      <text className="cx-axis" x="175" y="304" textAnchor="middle">left side of the needle</text>
      <text className="cx-axis" x="385" y="304" textAnchor="middle">right side of the needle</text>
    </svg>
  );
}
