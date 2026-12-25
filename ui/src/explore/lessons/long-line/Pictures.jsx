import "./line.css";

const Tower = ({ x }) => <path className="cx-tower" d={`M${x} 90 L${x - 14} 200 M${x} 90 L${x + 14} 200 M${x - 26} 108 H${x + 26} M${x - 7} 145 L${x + 11} 175 M${x + 7} 145 L${x - 11} 175`} />;

/** A line between a power station and a town. `heat` 0 to 1 colours the wires, `arrives` is written at the town. */
export function LinePicture({ heat, sent, wasted, amps }) {
  const w = 3 + 8 * Math.min(1, heat);
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`${sent} sent, ${wasted} lost on the way, ${amps} in each wire`}>
      <path className="cx-wire" d="M30 200 H490" />
      <Tower x={170} /><Tower x={350} />
      <path className="cx-cable" style={{ strokeWidth: w, opacity: 0.35 + 0.65 * Math.min(1, heat) }} d="M62 150 Q110 150 144 108 Q260 170 324 108 Q400 150 452 156" />
      <path className="cx-station" d="M34 200 V150 L48 138 V150 L62 138 V150 L76 138 V200 Z" />
      <path className="cx-station" d="M440 200 V166 L460 148 L480 166 V200 Z" />
      <text className="cx-note is-strong" x="55" y="226" textAnchor="middle">sent</text><text className="cx-note" x="55" y="244" textAnchor="middle">{sent}</text>
      <text className="cx-note is-strong" x="460" y="226" textAnchor="middle">town</text><text className="cx-note" x="460" y="244" textAnchor="middle">100 MW</text>
      <text className="cx-note is-strong" x="260" y="60" textAnchor="middle">{amps} in each wire</text>
      <text className="cx-note is-strong cx-hot" x="260" y="226" textAnchor="middle">lost as heat</text><text className="cx-note" x="260" y="244" textAnchor="middle">{wasted}</text>
    </svg>
  );
}
