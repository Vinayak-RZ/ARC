import { brief } from "../bench/fields.js";

/* Where everything sits: the top rail at y 60, the return at y 230. */
const LOOPS = {
  buck: { on: "M60 60H500V230H60Z", off: "M230 60H500V230H230Z", idle: "M420 60H500V230H420Z" },
  boost: { on: "M60 60H230V230H60Z M420 60H500V230H420Z", off: "M60 60H500V230H60Z", idle: "M420 60H500V230H420Z" },
  // The buck-boost output is negative, so its load current runs upwards in every state.
  "buck-boost": { on: "M60 60H230V230H60Z M420 60V230H500V60Z", off: "M230 60V230H500V60Z", idle: "M420 60V230H500V60Z" },
};

/* The wires, broken where a part sits so that an open switch is really open. */
const SHARED = "M60 230H500 M60 60V230 M420 60V119 M420 171V230 M500 60V125 M500 165V230 ";
const WIRES = {
  buck: "M60 60H124 M176 60H291 M359 60H500 M230 60V111 M230 179V230",
  boost: "M60 60H111 M179 60H291 M359 60H500 M230 60V119 M230 171V230",
  "buck-boost": "M60 60H119 M171 60H291 M359 60H500 M230 60V111 M230 179V230",
};

/** A part drawn along a wire: centred on (x, y), lying flat or standing. */
function Part({ kind, x, y, upright, lit, flip, closed, name, value }) {
  return (
    <g>
      <g transform={`translate(${x} ${y})${upright ? " rotate(90)" : ""}`}>
        {kind === "switch" ? (
          <><circle className="cp-dot" cx="-26" r="5" /><circle className="cp-dot" cx="26" r="5" /><path className={`cp-wire cp-blade${lit ? " is-live" : ""}`} d={closed ? "M-26 0H26" : "M-26 0L20 -24"} /></>
        ) : kind === "diode" ? (
          <g transform={flip ? "scale(-1 1)" : undefined}><path className="cp-wire" d="M-34 0H34" /><path className={`cp-diode${lit ? " is-live" : ""}`} d="M-15 -15L13 0L-15 15Z" /><path className="cp-wire" d="M13 -15V15" /></g>
        ) : (
          <path className={`cp-wire cp-coil${lit ? " is-live" : ""}`} d="M-34 0H-28a7 10 0 0 1 14 0a7 10 0 0 1 14 0a7 10 0 0 1 14 0a7 10 0 0 1 14 0H34" />
        )}
      </g>
      <text className="cp-name" x={upright ? x + 24 : x} y={upright ? y - 6 : y - 30} textAnchor={upright ? "start" : "middle"}>{name}</text>
      {value ? <text className="cp-value" x={upright ? x + 24 : x} y={upright ? y + 14 : y + 36} textAnchor={upright ? "start" : "middle"}>{value}</text> : null}
    </g>
  );
}

/**
 * The converter, alive. Dots move as fast as the current flows, the coil glows with the energy in it,
 * the capacitor fills with its voltage and the lamp shines with the power it gets.
 */
export function Scene({ topology, frame, p }) {
  const { on, diode, i, v, flow } = frame;
  const state = on ? "on" : diode ? "off" : "idle";
  const stored = Math.min(1, i / (frame.iFull || 1));
  const fill = Math.min(1, v / (frame.vFull || 1));
  const shine = Math.min(1, ((v * v) / p.r) / 30);
  const coil = { kind: "coil", lit: state !== "idle", name: "L", value: brief(p.l, "H") };
  const sw = { kind: "switch", closed: on, lit: on, name: "Switch" };
  const d = { kind: "diode", lit: state === "off", name: "Diode" };
  const [lx, ly] = topology === "buck" ? [325, 60] : topology === "boost" ? [145, 60] : [230, 145];
  return (
    <svg className="cp-circuit" viewBox="-40 14 636 240" role="img" aria-label={`${topology} converter, ${on ? "switch closed" : diode ? "diode conducting" : "both off"}`}>
      <defs>
        <radialGradient id="cp-glow"><stop offset="0" stopColor="#ffd76a" stopOpacity="1" /><stop offset="1" stopColor="#ffb02e" stopOpacity="0" /></radialGradient>
        <radialGradient id="cp-field"><stop offset="0" stopColor="#ff8a4c" stopOpacity="0.9" /><stop offset="1" stopColor="#ff8a4c" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx={lx} cy={ly} rx={30 + 42 * stored} ry={22 + 30 * stored} fill="url(#cp-field)" opacity={stored} />
      <circle cx="500" cy="145" r={30 + 46 * shine} fill="url(#cp-glow)" opacity={shine} />
      <path className="cp-wire" d={SHARED + WIRES[topology]} />
      <path className="cp-flow" d={LOOPS[topology][state]} style={{ strokeDashoffset: -flow }} opacity={i > 0.005 || v > 0.05 ? 1 : 0} />
      {topology === "buck" ? (<>
        <Part {...sw} x={150} y={60} />
        <Part {...d} x={230} y={145} upright flip />
        <Part {...coil} x={325} y={60} />
      </>) : topology === "boost" ? (<>
        <Part {...coil} x={145} y={60} />
        <Part {...sw} x={230} y={145} upright />
        <Part {...d} x={325} y={60} />
      </>) : (<>
        <Part {...sw} x={145} y={60} />
        <Part {...coil} x={230} y={145} upright />
        <Part {...d} x={325} y={60} flip />
      </>)}
      <circle className="cp-source" cx="60" cy="145" r="26" /><text className="cp-sign" x="60" y="141" textAnchor="middle">+</text><text className="cp-sign" x="60" y="161" textAnchor="middle">−</text>
      <text className="cp-name" x="26" y="150" textAnchor="end">{brief(p.vin, "V")}</text>
      {/* The capacitor, drawn as a tank that fills with its voltage. */}
      <rect className="cp-tank" x="402" y="119" width="36" height="52" rx="5" />
      <rect className="cp-charge" x="404" y={169 - 48 * fill} width="32" height={48 * fill} rx="3" />
      <text className="cp-name" x="396" y="150" textAnchor="end">C</text>
      {/* The load, drawn as a lamp. */}
      <circle className="cp-lamp" cx="500" cy="145" r="20" style={{ fill: `rgba(255, 205, 80, ${0.08 + 0.92 * shine})` }} />
      <path className="cp-filament" d="M489 152L495 138L500 150L505 138L511 152" />
      <text className="cp-name" x="528" y="142">Load</text><text className="cp-value" x="528" y="161">{brief(p.r, "Ω")}</text>
    </svg>
  );
}

const SWEEP = 240;
const polar = (a, r) => [110 + r * Math.cos((a * Math.PI) / 180), 108 + r * Math.sin((a * Math.PI) / 180)];
const arc = (from, to, r) => {
  const [x1, y1] = polar(from, r), [x2, y2] = polar(to, r);
  return `M${x1} ${y1}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
};
export const niceTop = (v) => [10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500, 1000].find((t) => t >= v) || Math.ceil(v / 500) * 500;

/** A dial for the output, with the wanted band marked when there is one. */
export function Gauge({ v, top, target, tol = 0.02, negative }) {
  const at = (x) => 150 + SWEEP * Math.min(1, Math.max(0, x / top));
  const needle = polar(at(v), 48);
  return (
    <svg className="cp-gauge" viewBox="0 0 220 170" role="img" aria-label={`Output dial from 0 to ${top} volts`}>
      <path className="cp-scale" d={arc(150, 390, 86)} />
      <path className="cp-level" d={arc(150, Math.max(150.5, at(v)), 86)} />
      {target ? <path className="cp-target" d={arc(at(target * (1 - tol)), at(target * (1 + tol)) + 0.5, 86)} /> : null}
      {[0, 0.5, 1].map((k) => { const [x, y] = polar(150 + SWEEP * k, 62); return <text key={k} className="cp-tick" x={x} y={y + 5} textAnchor="middle">{negative && k ? "−" : ""}{top * k}</text>; })}
      <line className="cp-needle" x1="110" y1="108" x2={needle[0]} y2={needle[1]} /><circle className="cp-dot" cx="110" cy="108" r="7" />
    </svg>
  );
}

/** A scrolling trace. `low` and `high` per slot, so that ripple thinner than a pixel still shows. */
export function Scope({ name, value, slots, lo, hi, pick, target, tone }) {
  const W = 600, H = 74;
  const py = (x) => H - 5 - ((x - lo) / (hi - lo || 1)) * (H - 10);
  const n = slots.length;
  const top = slots.map((s, k) => `${k ? "L" : "M"}${((k / Math.max(1, n - 1)) * W).toFixed(1)} ${py(pick(s)[1]).toFixed(1)}`).join("");
  const bottom = slots.map((s, k) => `L${((k / Math.max(1, n - 1)) * W).toFixed(1)} ${py(pick(s)[0]).toFixed(1)}`).reverse().join("");
  return (
    <figure className="cp-scope">
      <figcaption><span>{name}</span><b>{value}</b></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${name} over time, now ${value}`}>
        <path className="cp-grid" d={[0.25, 0.5, 0.75].map((k) => `M0 ${H * k}H${W}`).join("") + [1, 2, 3, 4, 5].map((k) => `M${(W / 6) * k} 0V${H}`).join("")} />
        {target ? <path className="cp-want" d={`M0 ${py(target)}H${W}`} /> : null}
        {n > 1 ? <path className={`cp-trace is-${tone}`} d={`${top}${bottom}Z`} /> : null}
      </svg>
    </figure>
  );
}
