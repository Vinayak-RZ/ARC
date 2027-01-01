import { brief } from "../bench/fields.js";
import { SAMPLES } from "./sim.js";

const TOP = 40, BOTTOM = 240, MID = 140, A = 200, B = 420;

/** A switch on a vertical wire, drawn open or closed. */
function Switch({ x, y, closed, name, side }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle className="cp-dot" cy="-24" r="5" /><circle className="cp-dot" cy="24" r="5" />
      <path className={`cp-wire${closed ? " is-live" : ""}`} d={closed ? "M0 -24V24" : "M0 24L-22 -16"} />
      <text className="cp-name" x={side * 16} y="6" textAnchor={side > 0 ? "start" : "end"}>{name}</text>
    </g>
  );
}

/**
 * The bridge at one moment, with a fan for a load. The closed switches show which way the battery is put
 * across the load; the dots show which way the current goes, which an inductive load can make different.
 */
export function Scene({ p, level, current, flow, turn }) {
  // At zero output both lower switches are closed and the load current circles through them.
  const s1 = level > 0, s2 = level <= 0, s3 = level < 0, s4 = level >= 0;
  const path = level === 0 ? `M${A} ${MID}H${B}V${BOTTOM}H${A}Z` : level > 0 ? `M60 ${TOP}H${A}V${MID}H${B}V${BOTTOM}H60` : `M60 ${TOP}H${B}V${MID}H${A}V${BOTTOM}H60`;
  // Dots run with the current: from A to B through the load when it is positive.
  const forward = level === 0 || level > 0 ? current >= 0 : current < 0;
  const push = level * p.vdc;
  return (
    <svg className="cp-circuit iv-circuit" viewBox="0 10 640 262" role="img" aria-label={`H bridge putting ${brief(push, "V")} across the load`}>
      <path className="cp-wire" d={`M60 ${TOP}H${B}M60 ${BOTTOM}H${B}M60 ${TOP}V${MID - 22}M60 ${MID + 22}V${BOTTOM}M${A} ${TOP}V66M${A} 114V166M${A} 214V${BOTTOM}M${B} ${TOP}V66M${B} 114V166M${B} 214V${BOTTOM}M${A} ${MID}H276M344 ${MID}H${B}`} />
      {Math.abs(current) > 0.02 ? <path className="cp-flow" d={path} style={{ strokeDashoffset: forward ? -flow : flow }} /> : null}
      <Switch x={A} y={90} closed={s1} name="S1" side={-1} />
      <Switch x={A} y={190} closed={s2} name="S2" side={-1} />
      <Switch x={B} y={90} closed={s3} name="S3" side={1} />
      <Switch x={B} y={190} closed={s4} name="S4" side={1} />
      <path className="cp-wire" d={`M38 ${MID - 22}H82M48 ${MID - 8}H72M38 ${MID + 8}H82M48 ${MID + 22}H72`} />
      <text className="cp-value" x="96" y={MID + 5}>{brief(p.vdc, "V")}</text>
      <circle className="cp-source" cx="310" cy={MID} r="34" />
      <g transform={`translate(310 ${MID}) rotate(${turn})`}>
        {[0, 120, 240].map((a) => <path key={a} className="iv-blade" transform={`rotate(${a})`} d="M0 0C6 -8 14 -26 4 -28C-8 -28 -6 -10 0 0Z" />)}
        <circle className="cp-dot" r="5" />
      </g>
      <text className="cp-name" x="310" y={MID - 44} textAnchor="middle">{brief(Number(push.toPrecision(3)), "V")}</text>
      <text className="cp-value" x="310" y={MID + 58} textAnchor="middle">{brief(Number(current.toPrecision(2)), "A")}</text>
    </svg>
  );
}

const W = 600, H = 160;

/** Two cycles of the output voltage, with the current over it and a line at the moment shown above. */
export function Wave({ out, vdc, at }) {
  const x = (k) => (k / (2 * SAMPLES)) * W;
  const yv = (v) => H / 2 - (v / (vdc * 1.15)) * (H / 2);
  const yi = (i) => H / 2 - (i / (out.peakI * 1.15 || 1)) * (H / 2);
  let v = `M0 ${H / 2}`;
  for (let c = 0; c < 2; c += 1) for (const [a, b, level] of out.pieces) v += `L${x((c + a) * SAMPLES).toFixed(1)} ${yv(level * vdc)}H${x((c + b) * SAMPLES).toFixed(1)}`;
  let i = "";
  for (let k = 0; k <= 2 * SAMPLES; k += 6) i += `${k ? "L" : "M"}${x(k).toFixed(1)} ${yi(out.i[k % SAMPLES]).toFixed(1)}`;
  return (
    <figure className="cp-scope rc-wave">
      <figcaption><span>Voltage (filled) and current (line)</span><b>up to {brief(Number(out.peakI.toPrecision(2)), "A")}</b></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Output voltage and load current over two cycles">
        <path className="cp-grid" d={`M0 ${H / 2}H${W}M${W / 2} 0V${H}`} />
        <path className="cp-trace" d={`${v}L${W} ${H / 2}Z`} />
        <path className="iv-current" d={i} />
        <path className="rc-now" d={`M${x(at)} 0V${H}`} />
      </svg>
    </figure>
  );
}

/** The frequencies inside the output. A pure sine would be the first bar alone. */
export function Spectrum({ spectrum }) {
  const top = Math.max(...spectrum, 1);
  return (
    <figure className="cp-scope iv-spectrum">
      <figcaption><span>Harmonics in the voltage</span><b>first {brief(Number(spectrum[0].toPrecision(3)), "V")} peak</b></figcaption>
      <svg viewBox={`0 0 ${W} 110`} preserveAspectRatio="none" role="img" aria-label={`Harmonics 1 to ${spectrum.length}: ${spectrum.map((m, k) => [k + 1, m / top]).filter(([, m]) => m > 0.08).map(([n]) => n).join(", ")} stand out`}>
        {spectrum.map((m, k) => <rect key={k} className={k ? "iv-bar" : "iv-bar is-first"} x={(k * W) / spectrum.length + 3} width={W / spectrum.length - 6} y={110 - (106 * m) / top} height={(106 * m) / top} />)}
      </svg>
      <div className="iv-orders" aria-hidden="true">{spectrum.map((_, k) => <i key={k}>{k % 2 === 0 ? k + 1 : ""}</i>)}</div>
    </figure>
  );
}
