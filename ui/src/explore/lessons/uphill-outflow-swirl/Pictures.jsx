import "./fields.css";
import { HERE, curl, flow, river, sides } from "./maths.js";

/** An arrow from (x, y), `long` pixels in the direction (dx, dy). Screen y points down. */
function Arrow({ x, y, dx, dy, long, className = "" }) {
  const size = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / size, dy / size];
  const head = Math.min(12, 3 + long * 0.22);
  const [ex, ey] = [x + ux * long, y + uy * long];
  return <path className={`uf-arrow ${className}`} d={`M${x} ${y}L${ex} ${ey}M${ex - ux * head - uy * head * 0.7} ${ey - uy * head + ux * head * 0.7}L${ex} ${ey}L${ex - ux * head + uy * head * 0.7} ${ey - uy * head - ux * head * 0.7}`} />;
}

/** A hill from above. Each ring joins points of the same height. */
export function Hill({ deg }) {
  const s = 72;
  const [x, y] = [260 + HERE[0] * s, 160 - HERE[1] * s];
  const a = (deg * Math.PI) / 180;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`A map of a hill. You face ${deg} degrees from east`}>
      {[90, 75, 60, 45, 30, 15].map((h) => {
        const c = -4 * Math.log(h / 100);
        return <g key={h}><ellipse className="uf-contour" cx="260" cy="160" rx={Math.sqrt(c) * s} ry={Math.sqrt(c / 2) * s} />{h % 30 === 0 ? <text className="cx-note" x={260 - Math.sqrt(c) * s} y="164" textAnchor="middle">{h} m</text> : null}</g>;
      })}
      <circle className="uf-dot" cx="260" cy="160" r="3" /><text className="cx-note" x="260" y="150" textAnchor="middle">top</text>
      <Arrow x={x} y={y} dx={Math.cos(a)} dy={-Math.sin(a)} long={62} className="is-you" />
      <circle className="uf-dot" cx={x} cy={y} r="7" /><text className="cx-note is-strong" x={x + 14} y={y + 24}>you</text>
    </svg>
  );
}

/** Water spreading from a crack, and a box that adds up what crosses its four sides. */
export function Leak({ x }) {
  const s = 78;
  const at = (px, py) => [260 + px * s, 160 - py * s];
  const out = sides(x, 0);
  const spots = [[1, 0, 24, 4], [0, 1, 0, -10], [-1, 0, -24, 4], [0, -1, 0, 20]];
  const [cx, cy] = at(x, 0);
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Flow out of the box: right ${out[0].toFixed(1)}, top ${out[1].toFixed(1)}, left ${out[2].toFixed(1)}, bottom ${out[3].toFixed(1)} litres a second`}>
      {Array.from({ length: 13 }, (_, i) => Array.from({ length: 7 }, (_, j) => {
        const [px, py] = [-3 + i * 0.5, -1.8 + j * 0.6];
        const [fx, fy] = flow(px, py);
        const [ax, ay] = at(px, py);
        const under = spots.some(([nx, ny, ox, oy]) => Math.abs(ax - cx - (nx * s) / 2 - ox) < 38 && Math.abs(ay - cy + (ny * s) / 2 - oy) < 18);
        if (under) return null; // a number stands here
        return <Arrow key={`${i}-${j}`} x={ax} y={ay} dx={fx} dy={-fy} long={Math.min(26, 6 + Math.hypot(fx, fy) * 9)} />;
      }))}
      <rect className="uf-box" x={cx - s / 2} y={cy - s / 2} width={s} height={s} />
      {out.map((v, i) => <text key={i} className="cx-note is-strong" x={cx + (spots[i][0] * s) / 2 + spots[i][2]} y={cy - (spots[i][1] * s) / 2 + spots[i][3]} textAnchor="middle">{`${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(1)}`}</text>)}
    </svg>
  );
}

/** A river seen from above, with a paddle wheel floating at y. */
export function River({ y }) {
  const s = 125;
  const cy = 165 - y * s;
  const turn = curl(y) / 2; // turns the wheel at half the curl, anticlockwise when positive
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`A paddle wheel in a river, ${Math.abs(turn) < 0.05 ? "not turning" : turn > 0 ? "turning anticlockwise" : "turning clockwise"}`}>
      <rect className="uf-bank" x="20" y="6" width="480" height="34" /><rect className="uf-bank" x="20" y="290" width="480" height="34" />
      <text className="cx-note" x="260" y="28" textAnchor="middle">bank</text><text className="cx-note" x="260" y="312" textAnchor="middle">bank</text>
      {[-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8].map((v) => <Arrow key={v} x={50} y={165 - v * s} dx={1} dy={0} long={river(v) * 95} />)}
      <g key={turn.toFixed(2)} className={Math.abs(turn) < 0.05 ? "" : "uf-turning"} style={{ "--turn": `${Math.min(60, 6.28 / Math.max(0.05, Math.abs(turn))).toFixed(1)}s`, "--way": turn > 0 ? "-360deg" : "360deg" }}>
        <circle cx="350" cy={cy} r="30" fill="none" />
        <path className="uf-wheel" d={`M320 ${cy}H380M350 ${cy - 30}V${cy + 30}M328.8 ${cy - 21.2}L371.2 ${cy + 21.2}M371.2 ${cy - 21.2}L328.8 ${cy + 21.2}`} />
      </g>
      <text className="cx-note is-strong" x="396" y={cy + 5}>{Math.abs(turn) < 0.05 ? "still" : turn > 0 ? "↺ turning" : "↻ turning"}</text>
    </svg>
  );
}
