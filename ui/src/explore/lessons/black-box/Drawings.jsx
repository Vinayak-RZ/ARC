import "./box.css";

const kohm = (r) => `${r.toFixed(1)} kΩ`;
const zig = (x, y) => `M${x} ${y}l6 -9l12 18l12 -18l12 18l12 -18l6 9`; // a resistor 60 wide

/** The closed box above, and the student's stand-in below. */
export function TwoBoxes({ volts, ohms, done }) {
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`A closed box, and below it a battery of ${volts.toFixed(1)} volts behind ${kohm(ohms)}`}>
      <rect className="bx-box is-shut" x="120" y="20" width="210" height="110" rx="10" />
      <text className="bx-ask" x="225" y="92" textAnchor="middle">?</text>
      <path className="bx-wire" d="M330 45H400M330 105H400" /><circle className="bx-end" cx="404" cy="45" r="4" /><circle className="bx-end" cx="404" cy="105" r="4" />
      <text className="cx-note is-strong" x="20" y="80">the box</text>
      <rect className={`bx-box${done ? " is-same" : ""}`} x="120" y="190" width="210" height="110" rx="10" />
      <path className="bx-wire" d="M160 238V215H220M280 215H400M160 252V275H400" />
      <path className="bx-part" d={`M142 238H178M150 252H170${zig(220, 215)}`} />
      <circle className="bx-end" cx="404" cy="215" r="4" /><circle className="bx-end" cx="404" cy="275" r="4" />
      <text className="cx-note is-strong" x="186" y="253">{volts.toFixed(1)} V</text><text className="cx-note is-strong" x="288" y="243" textAnchor="middle">{kohm(ohms)}</text>
      <text className="cx-note is-strong" x="20" y="250">your copy</text>
    </svg>
  );
}

/** Two batteries, one shared point. */
export function TwoBatteries({ a, b, both }) {
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Battery A ${a} volts, battery B ${b} volts, the point is at ${both.toFixed(1)} volts`}>
      <path className="bx-wire" d="M90 158V80H140M200 80H320M380 80H430V158M90 172V270H430V172M260 80V145M260 205V270" />
      <path className="bx-part" d={`M70 158H110M80 172H100M410 158H450M420 172H440${zig(140, 80)}${zig(320, 80)}M260 145l9 6l-18 12l18 12l-18 12l18 12l-9 6`} />
      <text className="cx-note is-strong" x="62" y="170" textAnchor="end">A</text><text className="cx-note" x="116" y="170">{a} V</text>
      <text className="cx-note is-strong" x="458" y="170">B</text><text className="cx-note" x="404" y="170" textAnchor="end">{b.toString().replace("-", "−")} V</text>
      <text className="cx-note" x="170" y="60" textAnchor="middle">1 kΩ</text><text className="cx-note" x="350" y="60" textAnchor="middle">2 kΩ</text><text className="cx-note" x="280" y="212">2 kΩ</text>
      <circle className="bx-point" cx="260" cy="80" r="7" />
      <text className="cx-note is-strong" x="260" y="42" textAnchor="middle">{both.toFixed(1).replace("-", "−")} V here</text>
    </svg>
  );
}
