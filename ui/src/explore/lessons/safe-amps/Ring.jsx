import "./ct.css";

/** A big conductor through an iron ring, wound with 80 turns, and what hangs on the two wires. */
export function Ring({ amps, state = "meter", reading, note, long = 0 }) {
  const mx = 330 + long * 110; // the meter moves away as the leads get longer
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`${amps} amps through a ring. ${note}`}>
      <circle className="ct-iron" cx="140" cy="150" r="74" />
      {Array.from({ length: 12 }, (_, i) => {
        const a = ((i * 25 - 137) * Math.PI) / 180;
        return <line key={i} className="ct-turn" x1={140 + 58 * Math.cos(a)} y1={150 + 58 * Math.sin(a)} x2={140 + 90 * Math.cos(a)} y2={150 + 90 * Math.sin(a)} />;
      })}
      <circle className="ct-bar" cx="140" cy="150" r="30" />
      <text className="cx-note is-strong" x="140" y="266" textAnchor="middle">{amps} A in the big conductor</text>
      {state === "meter" ? (
        <>
          <path className="ct-lead" d={`M228 122H${mx + 36}V114M228 178H${mx + 36}V186`} />
          <circle className="ct-meter" cx={mx + 36} cy="150" r="34" /><text className="ct-big" x={mx + 36} y="156" textAnchor="middle">{reading}</text>
        </>
      ) : state === "joined" ? (
        <path className="ct-lead" d="M228 122H330V178H228" />
      ) : (
        <>
          <path className="ct-lead" d="M228 122H330M228 178H330" />
          <circle className="ct-end" cx="330" cy="122" r="6" /><circle className="ct-end" cx="330" cy="178" r="6" />
          <path className="ct-spark" d="M330 128L322 142L338 152L322 162L330 172" />
          <text className="ct-big" x="352" y="156">{reading}</text>
        </>
      )}
      <text className="cx-note is-strong" x="376" y="230" textAnchor="middle">{note}</text>
    </svg>
  );
}
