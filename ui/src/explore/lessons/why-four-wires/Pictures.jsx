import "./wires.css";
import { SAFE } from "./maths.js";

/** Three wires on a tower, drawn to scale: 13 pixels to a metre. A spark jumps when they are too close. */
export function Tower({ apart }) {
  const reach = apart * 13;
  const xs = [260 - reach, 260, 260 + reach];
  const spark = apart < SAFE;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Three wires ${apart} metres apart on a tower${spark ? ", with a spark between them" : ""}`}>
      <path className="fw-steel" d={`M${xs[0] - 12} 70H${xs[2] + 12}M236 70L206 310M284 70L314 310M230 118L300 196M290 118L220 196M220 196L310 278M300 196L210 278`} />
      {xs.map((x, i) => <g key={i}><line className="fw-string" x1={x} y1="70" x2={x} y2="112" /><circle className="fw-wire" cx={x} cy="118" r="7" /></g>)}
      {spark ? <path className="fw-spark" d={`M${xs[0] + 8} 118L${xs[0] + reach * 0.35} 108L${xs[0] + reach * 0.5} 128L${xs[0] + reach * 0.7} 110L${xs[1] - 8} 118`} /> : null}
      <path className="fw-size" d={`M${xs[1]} 46H${xs[2]}M${xs[1]} 40V52M${xs[2]} 40V52`} />
      <text className="cx-note is-strong" x={(xs[1] + xs[2]) / 2} y="32" textAnchor="middle">{apart.toFixed(1)} m</text>
    </svg>
  );
}

/** The wires of one phase, end on. The glow is the air breaking down around them. */
export function Bundle({ n, r, ring, buzz }) {
  const px = 340; // pixels to a metre
  const at = Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n - Math.PI / 2 + (n === 4 ? Math.PI / 4 : n === 2 ? Math.PI / 2 : 0);
    return [260 + ring * px * Math.cos(a), 160 + ring * px * Math.sin(a)];
  });
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`${n} ${n > 1 ? "wires" : "wire"} of ${(r * 1000).toFixed(0)} millimetres radius${buzz ? ", glowing" : ", quiet"}`}>
      {n > 1 ? <circle className="fw-ring" cx="260" cy="160" r={ring * px} /> : null}
      {at.map(([x, y], i) => <g key={i}>{buzz ? <circle className="fw-glow" cx={x} cy={y} r={r * px + 20} /> : null}<circle className="fw-wire" cx={x} cy={y} r={r * px} /></g>)}
      <text className="cx-note is-strong" x="260" y="316" textAnchor="middle">{buzz ? "the air around it glows and buzzes" : "quiet"}</text>
    </svg>
  );
}
