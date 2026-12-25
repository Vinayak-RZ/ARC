import "./band.css";

/** The grid's magnet straight up, the rotor's magnet ahead of it, and a rubber band between them. */
export function Band({ deg, held }) {
  const [cx, cy, r] = [260, 178, 128];
  const at = (d, k = r) => [cx + k * Math.sin((d * Math.PI) / 180), cy - k * Math.cos((d * Math.PI) / 180)];
  const [qx, qy] = at(deg);
  const [mx, my] = at(deg / 2, r * (0.86 - deg / 500));
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={held ? `The rotor is ${Math.round(deg)} degrees ahead` : "The band has snapped and the rotor slips"}>
      <circle className="rb-ring" cx={cx} cy={cy} r={r + 14} />
      <line className="rb-grid" x1={cx} y1={cy} x2={cx} y2={cy - r} />
      <line className={`rb-rotor${held ? "" : " is-lost"}`} x1={cx} y1={cy} x2={qx} y2={qy} />
      {held ? <path className="rb-band" style={{ strokeWidth: 7 - deg / 20 }} d={`M${cx} ${cy - r}Q${mx} ${my} ${qx} ${qy}`} /> : <path className="rb-band is-lost" d={`M${cx} ${cy - r}q16 22 4 42M${qx} ${qy}q-26 6 -40 -10`} />}
      <circle className="rb-hub" cx={cx} cy={cy} r="9" /><circle className="rb-tip" cx={cx} cy={cy - r} r="8" /><circle className={`rb-tip is-rotor${held ? "" : " is-lost"}`} cx={qx} cy={qy} r="8" />
      <text className="cx-note is-strong" x={cx - 18} y={cy - r + 22} textAnchor="end">grid</text>
      <text className="cx-note is-strong" x={at(deg, r + 34)[0]} y={at(deg, r + 34)[1] + 5} textAnchor="start">rotor</text>
      <text className="rb-angle" x="30" y="50">{held ? `${Math.round(deg)}°` : "slipping"}</text>
    </svg>
  );
}
