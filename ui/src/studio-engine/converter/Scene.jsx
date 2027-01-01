import { brief } from "../bench/fields.js";

/* Where everything sits: the top rail at y 60, the return at y 230. */
const LOOPS = {
  buck: { on: "M60 60H500V230H60Z", off: "M230 60H500V230H230Z", idle: "M420 60H500V230H420Z" },
  boost: { on: "M60 60H230V230H60Z M420 60H500V230H420Z", off: "M60 60H500V230H60Z", idle: "M420 60H500V230H420Z" },
  // The buck-boost output is negative, so its load current runs upwards in every state.
  "buck-boost": { on: "M60 60H230V230H60Z M420 60V230H500V60Z", off: "M230 60V230H500V60Z", idle: "M420 60V230H500V60Z" },
};

/* The same paths cut into pieces, to show both halves of a period at once. */
const BLEND = {
  buck: { both: "M230 60H500V230H230", on: "M230 230H60V60H230", off: "M230 230V60" },
  boost: { both: "M230 230H60V60H230 M420 60H500V230H420", on: "M230 60V230", off: "M230 60H420 M420 230H230" },
  "buck-boost": { both: "M230 60V230 M420 60V230H500V60Z", on: "M230 230H60V60H230", off: "M230 230H420 M420 60H230" },
};

/* The wires, broken where a part sits so that an open switch is really open. */
const SHARED = "M60 230H500 M60 60V230 M420 60V119 M420 171V230 M500 60V125 M500 165V230 ";
const WIRES = {
  buck: "M60 60H124 M176 60H291 M359 60H500 M230 60V111 M230 179V230",
  boost: "M60 60H111 M179 60H291 M359 60H500 M230 60V119 M230 171V230",
  "buck-boost": "M60 60H119 M171 60H291 M359 60H500 M230 60V111 M230 179V230",
};

/** A part drawn along a wire: centred on (x, y), lying flat or standing. */
function Part({ kind, x, y, upright, lit, flip, closed, share, name, value }) {
  return (
    <g>
      <g transform={`translate(${x} ${y})${upright ? " rotate(90)" : ""}`}>
        {kind === "switch" ? (
          <><circle className="cp-dot" cx="-26" r="5" /><circle className="cp-dot" cx="26" r="5" />{share === undefined ? <path className={`cp-wire${lit ? " is-live" : ""}`} d={closed ? "M-26 0H26" : "M-26 0L20 -24"} /> : (<><path className="cp-wire is-live" d="M-26 0H26" opacity={Math.max(0.25, share)} /><path className="cp-wire" d="M-26 0L20 -24" opacity={Math.max(0.25, 1 - share)} /></>)}</>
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
 * the capacitor fills with its voltage and the lamp lights with the power it gets.
 */
export function Scene({ topology, frame, p, blend }) {
  const { on, diode, i, v, flow } = frame;
  // At full speed the switch is far too fast to see, so both paths show, each as bright as its share of the time.
  const share = blend ? frame.duty : undefined;
  const state = blend ? "blend" : on ? "on" : diode ? "off" : "idle";
  const flowing = i > 0.005 || v > 0.05;
  const dots = (d, opacity) => <path className="cp-flow" d={d} style={{ strokeDashoffset: -flow }} opacity={flowing ? opacity : 0} />;
  const stored = Math.min(1, i / (frame.iFull || 1));
  const fill = Math.min(1, v / (frame.vFull || 1));
  const shine = Math.min(1, ((v * v) / p.r) / 30);
  const coil = { kind: "coil", lit: state !== "idle", name: "L", value: brief(p.l, "H") };
  const sw = { kind: "switch", closed: on, lit: on, share, name: "Switch" };
  const d = { kind: "diode", lit: state === "off" || blend, name: "Diode" };
  const [lx, ly] = topology === "buck" ? [325, 60] : topology === "boost" ? [145, 60] : [230, 145];
  return (
    <svg className="cp-circuit" viewBox="-40 14 660 240" role="img" aria-label={`${topology} converter, ${blend ? "switching" : on ? "switch closed" : diode ? "diode conducting" : "both off"}`}>
      {/* Stored energy: more and wider field rings as the coil current rises. */}
      {[1, 2, 3].map((k) => stored * 3 > k - 0.7 ? <ellipse key={k} className="cp-field" cx={lx} cy={ly} rx={(34 + 11 * k) * (0.75 + 0.25 * stored)} ry={(8 + 4.5 * k) * (0.75 + 0.25 * stored)} /> : null)}
      {/* Power reaching the lamp: longer rays for more of it. */}
      {shine > 0.03 ? [0, 45, 135, 180, 225, 315].map((a) => <line key={a} className="cp-ray" x1={500 + 26 * Math.cos((a * Math.PI) / 180)} y1={145 + 26 * Math.sin((a * Math.PI) / 180)} x2={500 + (28 + 20 * shine) * Math.cos((a * Math.PI) / 180)} y2={145 + (28 + 20 * shine) * Math.sin((a * Math.PI) / 180)} />) : null}
      <path className="cp-wire" d={SHARED + WIRES[topology]} />
      {blend ? (<>{dots(BLEND[topology].both, 1)}{dots(BLEND[topology].on, Math.max(0.3, share))}{dots(BLEND[topology].off, Math.max(0.3, 1 - share))}</>) : dots(LOOPS[topology][state], 1)}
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
      <circle className="cp-lamp" cx="500" cy="145" r="20" style={{ fill: `color-mix(in srgb, var(--hi) ${Math.round(100 * shine)}%, var(--shade))` }} />
      <path className="cp-filament" style={{ stroke: shine > 0.45 ? "var(--bc-ink)" : "var(--on)" }} d="M489 152L495 138L500 150L505 138L511 152" />
      <text className="cp-name" x="554" y="142">Load</text><text className="cp-value" x="554" y="161">{brief(p.r, "Ω")}</text>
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
