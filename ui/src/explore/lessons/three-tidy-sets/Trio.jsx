import { PHASES, backward, forward, together } from "./maths.js";

const SETS = [["forward", "good", forward], ["backward", "second", backward], ["in step", "sum", together]];

/** The three ingredients side by side. Each `parts[i]` is the A arrow of that set, and `reach` is the longest arrow that fits. */
export function Trio({ parts, reach = 1, label }) {
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={label}>
      {SETS.map(([name, tone, make], n) => {
        const [cx, cy, k] = [90 + 170 * n, 150, 58 / reach];
        const size = Math.hypot(...parts[n]);
        return (
          <g key={name} className={`cx-arrow is-${size > 0.005 ? tone : "ghost"}`}>
            <circle cx={cx} cy={cy} r="58" style={{ fill: "none", stroke: "var(--ee-color-hairline)" }} />
            {size > 0.005 ? make(parts[n]).map(([x, y], i) => {
              const [ux, uy] = [x / size, -y / size];
              const side = n === 2 ? (i - 1) * 22 : 0; // three equal arrows would hide each other
              const [px, py] = [cx - uy * side, cy + ux * side];
              const [qx, qy] = [px + x * k, py - y * k];
              return (
                <g key={i}>
                  <line x1={px} y1={py} x2={qx} y2={qy} />
                  <text className="cx-note is-strong" x={px + ux * (size * k + 15)} y={py + uy * (size * k + 15) + 5} textAnchor="middle">{PHASES[i]}</text>
                </g>
              );
            }) : null}
            <text className="cx-note is-strong" x={cx} y="262" textAnchor="middle">{name}</text>
            <text className="cx-note" x={cx} y="283" textAnchor="middle">{size > 0.005 ? size.toFixed(2) : "none"}</text>
          </g>
        );
      })}
    </svg>
  );
}
