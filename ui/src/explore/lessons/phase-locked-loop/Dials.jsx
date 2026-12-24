import "./dials.css";

/** Two clock hands: the signal coming in, and the radio's own oscillator, some way behind it. */
export function Dials({ gap, locked }) {
  const shown = locked ? gap : Math.PI * 0.75;
  const hand = (x, name, back) => (
    <g>
      <circle className="cx-dial" cx={x} cy="150" r="92" />
      <g transform={`rotate(${35 - (back * 180) / Math.PI} ${x} 150)`}>
        <line className={back ? "cx-hand is-ours" : "cx-hand"} x1={x} y1="150" x2={x} y2="72" />
      </g>
      {back ? <line className="cx-hand is-ghost" x1={x} y1="150" x2={x} y2="72" transform={`rotate(35 ${x} 150)`} /> : null}
      <circle className="cx-needle-pin" cx={x} cy="150" r="5" />
      <text className="cx-note is-strong" x={x} y="272" textAnchor="middle">{name}</text>
    </g>
  );
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={locked ? `Our oscillator turns at the same speed, ${Math.round((gap * 180) / Math.PI)} degrees behind` : "Our oscillator keeps falling behind"}>
      {hand(140, "Signal coming in", 0)}
      {hand(380, "Our oscillator", shown || 0.0001)}
      <text className="cx-note" x="260" y="306" textAnchor="middle">{locked ? `same speed, ${Math.round((gap * 180) / Math.PI)}° behind` : "keeps falling behind"}</text>
    </svg>
  );
}
