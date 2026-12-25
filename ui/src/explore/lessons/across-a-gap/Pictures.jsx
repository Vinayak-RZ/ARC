import "./gap.css";
import { coupling } from "./maths.js";

const LINES = 10;

/** The pad below, the phone above. Field lines that reach the phone's coil are blue; the others turn back early. */
export function Gap({ mm }) {
  const y = 238 - mm * 4;
  const caught = Math.round(coupling(mm) * LINES);
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`A phone ${mm} millimetres above a charging pad. ${caught} of ${LINES} field lines reach its coil`}>
      <rect className="gp-phone" x="150" y={y - 22} width="220" height="22" rx="8" />
      {Array.from({ length: LINES }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const rank = Math.floor(i / 2);
        const x = 260 + side * (8 + rank * 17);
        const isCaught = i < caught;
        const top = isCaught ? y - 34 - (4 - rank) * 5 : Math.max(y + 16, 262 - 24 - (4 - rank) * 7);
        const out = 260 + side * (isCaught ? 218 - rank * 12 : 128 + (4 - rank) * 7);
        return <path key={i} className={`gp-field${isCaught ? " is-caught" : ""}`} d={`M${x} 272V${top + 12}Q${x} ${top} ${x + side * 14} ${top}H${out - side * 14}Q${out} ${top} ${out} ${top + 12}V272`} />;
      })}
      <ellipse className="gp-coil is-phone" cx="260" cy={y - 11} rx="84" ry="6" />
      <ellipse className="gp-coil" cx="260" cy="272" rx="92" ry="9" />
      <text className="cx-note is-strong" x="260" y="306" textAnchor="middle">charging pad</text>
      <text className="cx-note is-strong" x="260" y="24" textAnchor="middle">{caught} of {LINES} lines reach the phone</text>
    </svg>
  );
}

/** Two coils on one line. Each has an arrow for its own field; they move together as the coupling grows. */
export function Pair({ k, way }) {
  const apart = 190 - k * 120;
  const coils = [[260 - apart / 2, 1], [260 + apart / 2, way]];
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Two coils, their fields ${way > 0 ? "pointing the same way" : "pointing at each other"}`}>
      <path className="gp-wire" d={`M30 210H${coils[0][0] - 24}M${coils[0][0] + 24} 210H${coils[1][0] - 24}M${coils[1][0] + 24} 210H490`} />
      {coils.map(([x, dir], i) => (
        <g key={i}>
          {[-24, -12, 0, 12, 24].map((d) => <ellipse key={d} className={`gp-coil${i ? " is-phone" : ""}`} cx={x + d} cy="165" rx="9" ry="46" />)}
          <path className={`gp-arrow${i ? " is-phone" : ""}`} transform={`translate(${i ? x + 14 : x - 14} 84) scale(${dir} 1)`} d="M-34 -5H10V-14L36 0L10 14V5H-34Z" />
        </g>
      ))}
      <text className="cx-note is-strong" x="260" y="44" textAnchor="middle">{way > 0 ? "fields help each other" : "fields fight each other"}</text>
      <text className="cx-note" x="260" y="262" textAnchor="middle">{k >= 0.75 ? "wound close together" : k <= 0.25 ? "far apart" : "some way apart"}</text>
    </svg>
  );
}
