import { clamp } from "../../kit/plot.js";
import "../bridge-balance/bridge.css";

/** A meter face. `share` is the reading as a fraction of full scale; past 1 the needle hits the stop. */
function Face({ x, y, share }) {
  const over = share > 1.02;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle className="cx-meter" r="56" />
      <path className="cx-meter-scale" d="M-40 -10 A42 42 0 0 1 40 -10" />
      <text className="cx-tick" x="-38" y="12" textAnchor="middle">0</text>
      <text className="cx-tick" x="36" y="12" textAnchor="middle">full</text>
      <line className={`cx-needle${Math.abs(share - 1) <= 0.02 ? " is-zero" : ""}`} x1="0" y1="22" x2="0" y2="-32" transform={`rotate(${clamp(share, 0, 1.12) * 104 - 52} 0 22)`} style={over ? undefined : { stroke: "var(--ee-color-primary)" }} />
      <circle className="cx-needle-pin" cy="22" r="4" />
      <text className={`cx-note is-strong${over ? " cx-over" : ""}`} y="44" textAnchor="middle">{over ? "too much" : `${Math.round(share * 100)}%`}</text>
    </g>
  );
}

const Box = ({ x, y, name, value, turned }) => (
  <g>
    <rect className={`cx-part${turned ? " is-turned" : ""}`} x={x - 36} y={y - 12} width="72" height="24" rx="4" />
    <text className="cx-note is-strong" x={x} y={y - 20} textAnchor="middle">{name}</text>
    <text className="cx-note" x={x} y={y + 30} textAnchor="middle">{value}</text>
  </g>
);

const pipe = (mA, most) => 2 + 12 * Math.sqrt(clamp(mA / most, 0, 1));

/** Current arriving, splitting between the meter and the shunt. Wider line, more current. */
export function ShuntDrawing({ share, meterMa, shuntMa, totalMa, rs }) {
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Of ${totalMa} milliamps, ${meterMa.toFixed(1)} go through the meter and ${shuntMa.toFixed(1)} through the shunt`}>
      <path className="cx-flow" d="M20 170 H120" style={{ strokeWidth: pipe(totalMa, totalMa) }} />
      <path className="cx-flow" d="M400 170 H500" style={{ strokeWidth: pipe(totalMa, totalMa) }} />
      <path className="cx-flow" d="M120 170 V96 H400 V170" style={{ strokeWidth: pipe(meterMa, totalMa) }} />
      <path className="cx-flow is-second" d="M120 170 V264 H400 V170" style={{ strokeWidth: pipe(shuntMa, totalMa) }} />
      <Face x={260} y={96} share={share} />
      <Box x={260} y={264} name="Shunt" value={`${rs.toFixed(2)} Ω`} turned />
      <text className="cx-note is-strong" x="20" y="150">{totalMa} mA in</text>
      <text className="cx-note" x="330" y="84">{meterMa.toFixed(1)} mA</text>
      <text className="cx-note" x="330" y="286">{shuntMa.toFixed(1)} mA</text>
    </svg>
  );
}

/** The meter with a resistor in line, across a voltage. */
export function SeriesDrawing({ share, volts, rk }) {
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Meter with ${rk.toFixed(1)} kilohms in line across ${volts} volts`}>
      <path className="cx-wire" d="M50 130 V100 H470 V250 H50 V166" />
      <circle className="cx-part" cx="50" cy="148" r="18" />
      <text className="cx-note is-strong" x="50" y="153" textAnchor="middle">V</text>
      <text className="cx-note" x="76" y="153">{volts} V</text>
      <Box x={190} y={100} name="Resistor in line" value={`${rk.toFixed(1)} kΩ`} turned />
      <Face x={360} y={100} share={share} />
    </svg>
  );
}

/** Two equal resistors with a voltmeter across the lower one. */
export function LoadDrawing({ read, real, rv }) {
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`The voltmeter reads ${read.toFixed(2)} volts where ${real.toFixed(0)} was before it was connected`}>
      <path className="cx-wire" d="M70 147 V40 H240 V290 H70 V183" />
      <circle className="cx-part" cx="70" cy="165" r="18" />
      <text className="cx-note is-strong" x="70" y="170" textAnchor="middle">V</text>
      <text className="cx-note" x="96" y="170">10 V</text>
      {[96, 226].map((y) => <g key={y}><rect className="cx-part" x="228" y={y - 30} width="24" height="60" rx="4" /><text className="cx-note" x="216" y={y + 4} textAnchor="end">100 kΩ</text></g>)}
      <path className="cx-wire is-lead" d="M240 161 H400 V180 M400 272 V290 H240" />
      <circle className="cx-joint" cx="240" cy="161" r="4" /><circle className="cx-joint" cx="240" cy="290" r="4" />
      <circle className="cx-meter" cx="400" cy="226" r="46" />
      <text className="cx-note is-strong cx-reading" x="400" y="232" textAnchor="middle">{read.toFixed(2)} V</text>
      <text className="cx-note" x="400" y="150" textAnchor="middle">voltmeter, {rv}</text>
    </svg>
  );
}
