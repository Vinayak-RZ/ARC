import "./race.css";

/** The field after one full turn, and how far round the rotor got in the same time. */
export function Race({ slip }) {
  const behind = slip == null ? 360 : slip * 360;
  const a = (Math.min(behind, 359.9) * Math.PI) / 180;
  const R = 74;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={slip == null ? "The rotor has stopped while the field turns" : `After one turn of the field the rotor is ${behind.toFixed(0)} degrees behind`}>
      <circle className="cx-stator" cx="260" cy="165" r="122" />
      {[0, 60, 120, 180, 240, 300].map((d) => <circle key={d} className="cx-slot" cx="260" cy="59" r="8" transform={`rotate(${d} 260 165)`} />)}
      <circle className="cx-rotor" cx="260" cy="165" r="88" />
      {slip != null ? <path className="cx-lag" d={`M260 165 L260 ${165 - R} A${R} ${R} 0 ${behind > 180 ? 1 : 0} 0 ${260 - R * Math.sin(a)} ${165 - R * Math.cos(a)} Z`} /> : null}
      <path className="cx-field" d="M260 165 V66 M251 80 L260 64 L269 80" />
      <g transform={`rotate(${slip == null ? 0 : -behind} 260 165)`}>
        <rect className="cx-bar" x="254" y={165 - R} width="12" height={R * 2} rx="6" />
        <circle className="cx-bar-end" cx="260" cy={165 - R + 6} r="6" />
      </g>
      <text className="cx-note is-strong" x="276" y="30">Field</text>
      <text className="cx-note" x="400" y="150">Rotor</text>
      <text className="cx-note is-strong" x="400" y="170">{slip == null ? "stopped" : `${behind.toFixed(0)}° behind`}</text>
    </svg>
  );
}
