import "./arrows.css";

/** Arrows on a plane. Each is { at?: [x, y], to: [x, y], tone, label, flip? }, in units where `reach` is half the height. `x0` is where zero sits. */
export function Arrows({ arrows, reach, label, x0: cx = 260 }) {
  const [cy, k] = [165, 145 / reach];
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={label}>
      <line className="cx-grid" x1="30" x2="490" y1={cy} y2={cy} /><line className="cx-grid" x1={cx} x2={cx} y1="15" y2="315" />
      {arrows.map((a, i) => {
        const [x0, y0] = a.at ?? [0, 0];
        const [px, py, qx, qy] = [cx + x0 * k, cy - y0 * k, cx + (x0 + a.to[0]) * k, cy - (y0 + a.to[1]) * k];
        const long = Math.hypot(qx - px, qy - py);
        const turn = (Math.atan2(qy - py, qx - px) * 180) / Math.PI;
        // The label sits beside the middle of its arrow, on the left of the way it points, or on the right when flipped.
        const off = (a.flip ? -1 : 1) * 16;
        const [lx, ly] = [(px + qx) / 2 + (off * (qy - py)) / (long || 1), (py + qy) / 2 - (off * (qx - px)) / (long || 1)];
        const lean = (off * (qy - py)) / (long || 1);
        return (
          <g key={i} className={`cx-arrow is-${a.tone}`}>
            {long > 3 ? <line x1={px} y1={py} x2={qx} y2={qy} /> : <circle cx={px} cy={py} r="5" />}
            {long > 14 ? <path d="M0 0L-13 -6L-13 6Z" transform={`translate(${qx} ${qy}) rotate(${turn})`} /> : null}
            {a.label ? <text className="cx-note is-strong" x={lx} y={ly + 5} textAnchor={lean > 6 ? "start" : lean < -6 ? "end" : "middle"}>{a.label}</text> : null}
          </g>
        );
      })}
    </svg>
  );
}
