import { clamp } from "../../kit/plot.js";
import "../bridge-balance/bridge.css";
import "./circuit.css";

const coil = (x) => `M${x} 60 ${[0, 1, 2, 3].map(() => "a11 11 0 0 1 22 0").join(" ")}`;

/** Source, resistor, optional coil, and a capacitor drawn as a tank that fills. `level` 1 is the source voltage. */
export function Circuit({ r, level, coilText, volts, source = "5 V" }) {
  const top = 230;
  const h = clamp(level, 0, 1.75) * 80;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Series circuit, resistor ${r}, capacitor at ${volts}`}>
      <path className="cx-wire" d={`M50 147 V60 H110 M182 60 H${coilText ? 236 : 420} ${coilText ? "M324 60 H420" : ""} V88 M420 ${top + 12} V270 H50 V183`} />
      {coilText ? <path className="cx-wire" d={coil(236)} /> : null}
      <circle className="cx-part" cx="50" cy="165" r="18" />
      <text className="cx-note is-strong" x="50" y="170" textAnchor="middle">V</text>
      <text className="cx-note" x="76" y="170">{source}</text>
      <rect className="cx-part is-turned" x="110" y="48" width="72" height="24" rx="4" />
      <text className="cx-note is-strong" x="146" y="40" textAnchor="middle">Resistor</text>
      <text className="cx-note" x="146" y="90" textAnchor="middle">{r}</text>
      {coilText ? <><text className="cx-note is-strong" x="280" y="34" textAnchor="middle">Coil</text><text className="cx-note" x="280" y="90" textAnchor="middle">{coilText}</text></> : null}
      <rect className="cx-tank" x="384" y={top - 140} width="72" height="140" />
      <rect className="cx-fill" x="384" width="72" y={top - h} height={h} />
      <line className="cx-target" x1="374" x2="466" y1={top - 80} y2={top - 80} />
      <path className="cx-plate" d={`M378 ${top - 142} H462 M378 ${top + 2} H462`} />
      <path className="cx-wire" d={`M420 ${top + 2} V${top + 12}`} />
      <text className="cx-note is-strong" x="370" y={top - 60} textAnchor="end">Capacitor</text>
      <text className="cx-note" x="370" y={top - 42} textAnchor="end">{volts}</text>
    </svg>
  );
}
