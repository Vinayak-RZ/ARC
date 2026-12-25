import "./boxes.css";

/** Two boxes that each halve the voltage, joined. Voltages are for 10 V in. */
export function Two({ k, out }) {
  const volts = out * 10;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`10 volts in, ${(volts * 2).toFixed(1)} volts in the middle, ${volts.toFixed(2)} volts out`}>
      <path className="br-wire" d="M30 130H100M210 130H310M420 130H490M30 200H100M210 200H310M420 200H490" />
      <rect className="br-box" x="100" y="105" width="110" height="120" rx="10" /><rect className="br-box" x="310" y="105" width="110" height="120" rx="10" />
      <text className="br-big" x="155" y="158" textAnchor="middle">÷ 2</text><text className="br-big" x="365" y="158" textAnchor="middle">÷ 2</text>
      <text className="cx-note is-strong" x="155" y="196" textAnchor="middle">1 k, 1 k</text><text className="cx-note is-strong" x="365" y="196" textAnchor="middle">{k} k, {k} k</text>
      <text className="br-big" x="48" y="90" textAnchor="middle">10 V</text><text className="br-big" x="260" y="90" textAnchor="middle">{(volts * 2).toFixed(1)} V</text><text className="br-big" x="468" y="90" textAnchor="middle">{volts.toFixed(2)} V</text>
      <text className="cx-note" x="260" y="270" textAnchor="middle">alone, the first box would give 5 V here</text>
    </svg>
  );
}

/** n equal boxes in a row and a meter at the front. */
export function Row({ n, ohms }) {
  const w = 300 / Math.max(n, 3);
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`${n} boxes in a row. At the front they feel like ${ohms.toFixed(3)} kilohms`}>
      <circle className="br-box" cx="80" cy="165" r="50" /><text className="br-big" x="80" y="163" textAnchor="middle">{ohms.toFixed(3)}</text><text className="cx-note is-strong" x="80" y="184" textAnchor="middle">kΩ</text>
      <path className="br-wire" d={`M124 142H${160 + n * w}M124 188H${160 + n * w}`} />
      {Array.from({ length: n }, (_, i) => <rect key={i} className="br-box" x={164 + i * w} y="122" width={w - 10} height="86" rx="7" />)}
      <text className="cx-note is-strong" x="310" y="246" textAnchor="middle">{n} {n > 1 ? "boxes" : "box"}</text>
    </svg>
  );
}
