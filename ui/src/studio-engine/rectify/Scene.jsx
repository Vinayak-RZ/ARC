import { brief } from "../bench/fields.js";
import { STEPS, TOPOLOGIES, legs } from "./sim.js";

const TOP = 40, BOTTOM = 240, MID = 140, LAMP = 540;
const LEG_X = { 1: [210], 2: [190, 290], 3: [170, 240, 310] };
const NODE_Y = { 1: [MID], 2: [MID - 22, MID + 22], 3: [MID - 30, MID, MID + 30] };

/** A thyristor or diode on a vertical wire, conducting upwards. */
function Device({ x, y, lit, gate, name }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path className={`cp-diode${lit ? " is-live" : ""}`} d="M-15 13L0 -13L15 13Z" />
      <path className="cp-wire" d="M-15 -13H15" />
      {gate ? <path className={`cp-wire${lit ? " is-live" : ""}`} d="M7 -2L22 10H30" /> : null}
      <text className="cp-name" x="-20" y="6" textAnchor="end">{name}</text>
    </g>
  );
}

/** The rectifier, slowed down: the lit devices are the ones carrying the current, and the lamp follows the output. */
export function Scene({ p, sample, flow }) {
  const t = TOPOLOGIES[p.topology];
  const xs = LEG_X[t.legs], ys = NODE_Y[t.legs];
  const gated = p.alpha > 0;
  const { up, down, on, vo, load } = sample;
  const shine = Math.min(1, (load / (Math.SQRT2 * p.vrms)) ** 2);
  // The supply feeds each leg at its own height, and the current comes back through another leg or the neutral.
  const feed = (k) => `M86 ${ys[k]}H${xs[k]}`;
  const neutral = t.bridge ? "" : `M60 166V${BOTTOM}H${xs[0]}`;
  const loop = on
    ? `${feed(up)}V${TOP}H${LAMP}V${BOTTOM}H${t.bridge ? `${xs[down]}V${ys[down]}H86` : "60V166"}`
    : p.filter === "cap" && vo > 1 ? `M460 ${MID - 30}V${TOP}H${LAMP}V${BOTTOM}H460V${MID + 30}`
      : p.filter === "coil" && sample.io > 1e-3 ? `M${xs[0]} ${TOP}H${LAMP}V${BOTTOM}H${xs[0]}Z` : "";
  return (
    <svg className="cp-circuit" viewBox="0 10 660 262" role="img" aria-label={`${t.name} rectifier, ${on ? `${t.bridge ? "devices" : "device"} in leg ${up + 1}${down === null ? "" : ` and ${down + 1}`} conducting` : "nothing conducting"}`}>
      {xs.map((x, k) => (
        <g key={x}>
          <path className="cp-wire" d={`${feed(k)}M${x} ${t.bridge ? BOTTOM : ys[k]}V${TOP}`} />
          <circle className="cp-dot" cx={x} cy={ys[k]} r="5" />
        </g>
      ))}
      <path className="cp-wire" d={`M${xs[0]} ${TOP}H${p.filter === "coil" ? 356 : LAMP}${p.filter === "coil" ? `M424 ${TOP}H${LAMP}` : ""}V${MID - 30}M${LAMP} ${MID + 30}V${BOTTOM}H${xs[0]}${neutral}`} />
      {p.filter === "coil" ? <><path className="cp-wire cp-coil" d={`M356 ${TOP}a8.5 11 0 0 1 17 0a8.5 11 0 0 1 17 0a8.5 11 0 0 1 17 0a8.5 11 0 0 1 17 0`} /><text className="cp-value" x="390" y={TOP + 24} textAnchor="middle">{brief(p.l, "H")}</text></> : null}
      {p.filter === "cap" ? (
        <g>
          <path className="cp-wire" d={`M460 ${TOP}V${MID - 30}M460 ${MID + 30}V${BOTTOM}`} />
          <rect className="cp-tank" x="442" y={MID - 30} width="36" height="60" rx="5" />
          <rect className="cp-charge" x="444" y={MID + 28 - 56 * Math.min(1, vo / (Math.SQRT2 * p.vrms))} width="32" height={56 * Math.min(1, vo / (Math.SQRT2 * p.vrms))} rx="3" />
          <text className="cp-value" x="434" y={MID + 5} textAnchor="end">{brief(p.c, "F")}</text>
        </g>
      ) : null}
      {loop ? <path className="cp-flow" d={loop} style={{ strokeDashoffset: -flow }} /> : null}
      {xs.map((x, k) => (
        <g key={x}>
          <Device x={x} y={(TOP + ys[0]) / 2 - 2} lit={on && up === k} gate={gated} name={`T${k + 1}`} />
          {t.bridge ? <Device x={x} y={(BOTTOM + ys[t.legs - 1]) / 2 + 2} lit={on && down === k} gate={gated} name={`B${k + 1}`} /> : null}
        </g>
      ))}
      <circle className="cp-source" cx="60" cy={MID} r="26" />
      <path className="cp-filament" style={{ stroke: "var(--on)" }} d={`M44 ${MID}q8 -18 16 0t16 0`} />
      <text className="cp-value" x="60" y={MID - 38} textAnchor="middle">{brief(p.vrms, "V")} ~</text>
      {shine > 0.03 ? [0, 45, 135, 180, 225, 315].map((a) => <line key={a} className="cp-ray" x1={LAMP + 38 * Math.cos((a * Math.PI) / 180)} y1={MID + 38 * Math.sin((a * Math.PI) / 180)} x2={LAMP + (40 + 24 * shine) * Math.cos((a * Math.PI) / 180)} y2={MID + (40 + 24 * shine) * Math.sin((a * Math.PI) / 180)} />) : null}
      <circle className="cp-lamp" cx={LAMP} cy={MID} r="30" style={{ fill: `color-mix(in srgb, var(--hi) ${Math.round(100 * shine)}%, var(--shade))` }} />
      <path className="cp-filament" style={{ stroke: shine > 0.45 ? "var(--bc-ink)" : "var(--on)" }} d={`M${LAMP - 16} ${MID + 10}l8 -20l8 17l8 -17l8 20`} />
      <text className="cp-value" x={LAMP + 70} y={MID + 5}>{brief(p.r, "Ω")}</text>
    </svg>
  );
}

const W = 600, H = 170;

/** Two mains cycles: the supply behind, the output in front, and a line at the moment shown above. */
export function Wave({ p, out, at }) {
  const t = TOPOLOGIES[p.topology];
  const every = 6;
  const supply = [];
  const phases = t.three ? 3 : 1;
  for (let k = 0; k < phases; k += 1) {
    const pts = [];
    for (let n = 0; n <= 2 * STEPS; n += every) {
      const v = legs(p.topology, p.vrms, (360 * n) / STEPS);
      pts.push([n, t.three ? v[k] : t.bridge ? v[0] - v[1] : v[0]]);
    }
    supply.push(pts);
  }
  const output = [];
  for (let n = 0; n <= 2 * STEPS; n += every) output.push([n, out.samples[n % STEPS].vo]);
  const lamp = p.filter === "coil" ? output.map(([n]) => [n, out.samples[n % STEPS].load]) : null;
  const values = [...supply.flat(), ...output].map(([, v]) => v);
  const hi = Math.max(...values, 1) * 1.05, lo = Math.min(...values, 0) * 1.05;
  const x = (n) => (n / (2 * STEPS)) * W;
  const y = (v) => H - ((v - lo) / (hi - lo)) * H;
  const line = (pts) => pts.map(([n, v], k) => `${k ? "L" : "M"}${x(n).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  return (
    <figure className="cp-scope rc-wave">
      <figcaption><span>{lamp ? "Supply (thin), before the coil (filled), at the lamp (dark)" : "Supply (thin) and output (filled)"}</span><b>average {brief(n3(out.mean), "V")}</b></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Supply and output voltage over two cycles, average ${brief(n3(out.mean), "V")}`}>
        <path className="cp-grid" d={`M0 ${y(0)}H${W}` + [1, 2, 3].map((k) => `M${(W / 4) * k} 0V${H}`).join("")} />
        <path className="cp-trace" d={`${line(output)}L${W} ${y(0)}L0 ${y(0)}Z`} />
        {supply.map((pts, k) => <path key={k} className="rc-supply" d={line(pts)} />)}
        {lamp ? <path className="rc-lamp" d={line(lamp)} /> : null}
        <path className="cp-want" d={`M0 ${y(out.mean)}H${W}`} />
        <path className="rc-now" d={`M${x(at)} 0V${H}`} />
      </svg>
    </figure>
  );
}
const n3 = (v) => Number(v.toPrecision(3));
