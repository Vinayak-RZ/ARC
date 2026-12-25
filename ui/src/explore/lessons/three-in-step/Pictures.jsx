import "./phases.css";
import { GROUPS, each } from "./maths.js";

const at = (cx, cy, long, deg) => [cx + long * Math.cos((deg * Math.PI) / 180), cy - long * Math.sin((deg * Math.PI) / 180)];

function Arrow({ cx, cy, long, deg, tone = "" }) {
  const [x, y] = at(cx, cy, long, deg);
  const [ax, ay] = at(x, y, 13, deg + 153);
  const [bx, by] = at(x, y, 13, deg - 153);
  return <path className={`xf-arrow ${tone}`} d={`M${cx} ${cy}L${x} ${y}M${ax} ${ay}L${x} ${y}L${bx} ${by}`} />;
}

/** Two 230 V arrows from one point. The dashed line between their tips is the voltage between the two wires. */
export function Tips({ apart, volts }) {
  const [a, b] = [at(260, 215, 145, 90 - apart / 2), at(260, 215, 145, 90 + apart / 2)];
  const lift = apart > 40 ? -12 : -18;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Two arrows of 230 volts, ${apart} degrees apart, with ${volts.toFixed(0)} volts between the tips`}>
      <line className="xf-tie" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
      <Arrow cx={260} cy={215} long={145} deg={90 + apart / 2} tone="is-first" /><Arrow cx={260} cy={215} long={145} deg={90 - apart / 2} tone="is-second" />
      <text className="cx-note is-strong" x="260" y={(a[1] + b[1]) / 2 + lift} textAnchor="middle">{volts.toFixed(0)} V</text>
      <text className="cx-note" x="260" y="244" textAnchor="middle">neutral</text>
      <text className="cx-note" x="260" y="306" textAnchor="middle">each arrow is 230 V long</text>
    </svg>
  );
}

/** The same phase from both transformers. The red line is the voltage left between them. */
export function Pair({ group, extra }) {
  const long = 210;
  const one = at(120, 235, long, 30);
  const twoLong = long * (1 + extra / 100);
  const two = at(120, 235, twoLong, GROUPS[group]);
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`The first output is 30 degrees ahead, the second ${GROUPS[group]} degrees`}>
      <line className="xf-gap" x1={one[0]} y1={one[1]} x2={two[0]} y2={two[1]} />
      <Arrow cx={120} cy={235} long={twoLong} deg={GROUPS[group]} tone="is-second" /><Arrow cx={120} cy={235} long={long} deg={30} tone="is-first" />
      <text className="cx-note is-strong" x={one[0] - 34} y={one[1] - 20} textAnchor="middle">first, Dyn11</text>
      {group === "Dyn11" ? <text className="cx-note is-strong" x={two[0] + 10} y={two[1] + 34}>second, {group}</text> : <text className="cx-note is-strong" x={two[0] + 12} y={Math.min(316, two[1] + 5)}>second, {group}</text>}
    </svg>
  );
}

/** Three transformers, or two and an empty place, each filled to its own load. */
export function Bank({ units, load }) {
  const own = each(units, load);
  const over = own > 100.5;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`${units} transformers, each at ${own.toFixed(0)} percent`}>
      {[0, 1, 2].map((i) => {
        const x = 60 + i * 145;
        const gone = i >= units;
        const h = Math.min(190, own * 1.6);
        return (
          <g key={i}>
            <rect className={`xf-unit${gone ? " is-gone" : ""}`} x={x} y="60" width="110" height="190" rx="8" />
            {gone ? <text className="cx-note is-strong" x={x + 55} y="160" textAnchor="middle">burned out</text> : <><rect className={`xf-fill${over ? " is-over" : ""}`} x={x + 6} y={250 - h} width="98" height={h} rx="5" /><text className="cx-note is-strong" x={x + 55} y="280" textAnchor="middle">{own.toFixed(0)}% full</text></>}
          </g>
        );
      })}
      <line className="xf-tie" x1="44" y1="90" x2="478" y2="90" /><text className="cx-note" x="486" y="94">full</text>
    </svg>
  );
}
