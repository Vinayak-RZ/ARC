import "./ring.css";

const AT = [[80, 250], [440, 250], [260, 60]];
const MID = [[260, 262], [122, 150], [398, 150]];

/** Three buses and their lines. Each arrow shows which way the power goes, thicker for more. */
export function Ring({ mw, limit, gen, station, load }) {
  const pairs = [[0, 1], [0, 2], [1, 2]];
  const said = mw.map((m, i) => `line ${i + 1} carries ${Math.round(Math.abs(m))} megawatts`).join(", ");
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={said}>
      {pairs.map(([a, b], i) => {
        const [p, q] = mw[i] >= 0 ? [AT[a], AT[b]] : [AT[b], AT[a]];
        const over = Math.abs(mw[i]) > limit + 0.5;
        const [cx, cy] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        const turn = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
        return (
          <g key={i} className={`rg-line${over ? " is-over" : ""}`}>
            <path d={`M${p} L${q}`} style={{ strokeWidth: 2 + Math.abs(mw[i]) / 14 }} />
            {Math.abs(mw[i]) > 1 ? <path className="rg-arrow" d="M-9 -9 L9 0 L-9 9 Z" transform={`translate(${cx} ${cy}) rotate(${turn})`} /> : null}
            <text x={MID[i][0]} y={MID[i][1] + (i === 0 ? 22 : 0)} textAnchor={i === 0 ? "middle" : i === 1 ? "end" : "start"}>{Math.round(Math.abs(mw[i]))} MW</text>
          </g>
        );
      })}
      {AT.map(([x, y], i) => <circle key={i} className="rg-bus" cx={x} cy={y} r="11" />)}
      <text className="cx-note is-strong" x="80" y="290" textAnchor="middle">big station</text><text className="cx-note" x="80" y="310" textAnchor="middle">{Math.round(station)} MW</text>
      <text className="cx-note is-strong" x="440" y="290" textAnchor="middle">wind farm</text><text className="cx-note" x="440" y="310" textAnchor="middle">{Math.round(gen)} MW</text>
      <text className="cx-note is-strong" x="260" y="22" textAnchor="middle">town</text><text className="cx-note" x="260" y="40" textAnchor="middle">{load} MW</text>
    </svg>
  );
}
