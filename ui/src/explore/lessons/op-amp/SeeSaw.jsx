import "./seesaw.css";

/** The two resistors as the arms of a see-saw. Height is voltage, arm length is resistance, the pivot is the minus input. */
export function SeeSaw({ vin, out, minus, rin, rf, clipped }) {
  const [x0, x1, y0, k] = [70, 450, 165, 11];
  const xp = x0 + ((x1 - x0) * rin) / (rin + rf);
  const y = (v) => y0 - v * k;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Input ${vin} volts, output ${out.toFixed(1)} volts, minus input ${minus.toFixed(2)} volts`}>
      <line className="cx-grid" x1="30" x2="490" y1={y0} y2={y0} />
      <text className="cx-tick" x="26" y={y0 + 4} textAnchor="end">0</text>
      {[12, -12].map((v) => <g key={v}><line className="cx-target" x1="30" x2="490" y1={y(v)} y2={y(v)} /><text className="cx-note" x="490" y={y(v) + (v > 0 ? -7 : 17)} textAnchor="end">{v > 0 ? "supply, +12 V" : "supply, −12 V"}</text></g>)}
      <path className="cx-pivot" d={`M${xp} ${y0} l-13 24 h26 Z`} />
      <line className="cx-beam" x1={x0} y1={y(vin)} x2={xp} y2={y(minus)} />
      <line className="cx-beam is-second" x1={xp} y1={y(minus)} x2={x1} y2={y(out)} />
      <circle className={clipped ? "cx-hub is-bad" : "cx-hub"} cx={xp} cy={y(minus)} r="6" />
      <circle className="cx-end" cx={x0} cy={y(vin)} r="7" />
      <circle className="cx-end is-second" cx={x1} cy={y(out)} r="7" />
      <text className="cx-note is-strong" x={x0} y={y(vin) - 16} textAnchor="middle">in {vin} V</text>
      <text className="cx-note is-strong" x={x1} y={y(out) + (out < -10 ? -16 : 26)} textAnchor="middle">out {out.toFixed(1).replace("-", "−")} V</text>
      <text className="cx-note" x={xp + 18} y={y0 + 42}>{rin} kΩ and {rf} kΩ</text>
    </svg>
  );
}
