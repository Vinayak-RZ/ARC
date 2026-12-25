import "./node.css";
import { ARMS, into } from "./maths.js";

/** The point in the middle, with a current arrow on each of its three wires. Wider means more current. */
export function Node({ v, balanced }) {
  const flow = into(v);
  const places = [[70, 80, 1, 0], [450, 80, -1, 0], [260, 270, 0, -1]]; // outer end, and the direction towards the point
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={ARMS.map(([name], i) => `${name}: ${Math.abs(flow[i]).toFixed(2)} milliamps ${flow[i] > 0 ? "in" : "out"}`).join(", ")}>
      {ARMS.map(([name, , k], i) => {
        const [x, y, dx, dy] = places[i];
        const size = Math.min(12, 2 + Math.abs(flow[i]) * 2.2);
        const [mx, my] = [(x + 260) / 2, (y + 80) / 2];
        const turn = (Math.atan2(dy, dx) * 180) / Math.PI + (flow[i] < 0 ? 180 : 0);
        return (
          <g key={name}>
            <line className="nd-wire" x1={x} y1={y} x2="260" y2="80" />
            {Math.abs(flow[i]) > 0.02 ? <path className={flow[i] > 0 ? "nd-in" : "nd-out"} d={`M${-size - 8} ${-size}L${size + 10} 0L${-size - 8} ${size}Z`} transform={`translate(${mx} ${my}) rotate(${turn})`} /> : null}
            <text className="cx-note is-strong" x={i === 2 ? 296 : mx} y={i === 2 ? my + 4 : my - 26} textAnchor={i === 2 ? "start" : "middle"}>{Math.abs(flow[i]).toFixed(1)} mA {flow[i] > 0 ? "in" : "out"}</text>
            <text className="cx-note" x={i === 2 ? 296 : mx} y={i === 2 ? my + 24 : my + 34} textAnchor={i === 2 ? "start" : "middle"}>{k} kΩ</text>
          </g>
        );
      })}
      <circle className={`nd-end`} cx="70" cy="80" r="5" /><circle className="nd-end" cx="450" cy="80" r="5" />
      <text className="cx-note is-strong" x="70" y="112" textAnchor="middle">10 V</text><text className="cx-note is-strong" x="450" y="112" textAnchor="middle">4 V</text>
      <path className="nd-wire" d="M236 270H284M244 278H276M252 286H268" /><text className="cx-note is-strong" x="260" y="310" textAnchor="middle">0 V</text>
      <circle className={`nd-point${balanced ? " is-done" : ""}`} cx="260" cy="80" r="13" />
      <text className="nd-volts" x="260" y="36" textAnchor="middle">{v.toFixed(2)} V</text>
    </svg>
  );
}
