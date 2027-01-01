import { GAP, LAMP_W } from "./live.js";
import { nowOf, useDots, useLive } from "./liveStore.js";

/** A resistor named Lamp is drawn as one. It is still only a resistor to the simulator. */
export const isLamp = (data) => data?.kind === "resistor" && /^lamp/i.test(data?.refdes || "");


const share = (v) => Math.round(Math.min(1, v) * 20) / 20; // in steps, so a part is redrawn only when it looks different
const RAYS = [0, 45, 135, 180, 225, 315, 90, 270];

/** What a part shows of itself now: the lead its dots follow, and the rest of the picture. */
function usePart(id, data) {
  const kind = data.kind;
  return useLive((s) => {
    const p = s.answer?.parts[id];
    if (!p || s.broken) return 0;
    const i = nowOf(s, p.i) || 0;
    const v = nowOf(s, p.v) || 0;
    if (kind === "resistor") {
      const w = Math.abs(i * v);
      return isLamp(data) ? Math.round(Math.min(1.3, Math.sqrt(w / LAMP_W)) * 50) / 50 : share(Math.sqrt(w / (s.answer.pFull || 1)));
    }
    if (kind === "capacitor") return Math.sign(v) * share(Math.abs(v) / (s.answer.vFull || 1));
    return Math.sign(i) * share(Math.abs(i) / (s.answer.iFull || 1));
  });
}

const SIZE = { resistor: [80, 28], capacitor: [68, 32], inductor: [80, 28], source_v: [44, 64], source_i: [44, 64], diode: [56, 28], switch: [64, 28], ground: [36, 36] };
const LEADS = {
  resistor: "M0 14 H14 L20 6 L32 22 L44 6 L56 22 L62 14 H80",
  lamp: "M0 14 H23 M57 14 H80",
  capacitor: "M0 16 H26 M42 16 H68",
  inductor: "M0 14 H12 a7 11 0 0 1 14 0 a7 11 0 0 1 14 0 a7 11 0 0 1 14 0 a7 11 0 0 1 14 0 H80",
  source_v: "M22 0 V14 M22 50 V64",
  source_i: "M22 0 V14 M22 50 V64",
  diode: "M0 14 H56",
  ground: "M18 0 V16",
};

/** A part of the Circuit Studio, showing what the simulator says it is doing. Same size and ends as the plain symbol. */
export function LivePart({ id, data }) {
  const now = usePart(id, data);
  const dots = useDots("parts", id);
  const broken = useLive((s) => s.broken);
  const kind = SIZE[data.kind] ? data.kind : "resistor";
  const lamp = isLamp(data);
  const closed = kind === "switch" && Number(data.value) >= 0.5;
  const lead = lamp ? LEADS.lamp : kind === "switch" ? (closed ? "M0 14 H64" : "M0 14 H16 M48 14 H64") : LEADS[kind];
  const [w, h] = SIZE[kind];
  const size = Math.abs(now);
  return (
    <svg className={`lp is-${lamp ? "lamp" : kind}`} width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {/* The coil's field: more and wider rings as its current rises. */}
      {kind === "inductor" ? [1, 2, 3].map((k) => (size * 3 > k - 0.6 ? <ellipse key={k} className="lp-field" cx="40" cy="10" rx={27 + 6 * k} ry={10 + 3.5 * k} /> : null)) : null}
      <path className="lp-line" d={lead} style={kind === "resistor" && !lamp ? { stroke: `color-mix(in srgb, var(--hi) ${size * 100}%, var(--on))`, strokeWidth: 2.4 + 1.6 * size } : undefined} />
      {lamp ? (
        <>
          {size > 0.08 ? RAYS.map((a) => { const [x, y] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]; return <line key={a} className="lp-ray" x1={40 + 21 * x} y1={14 + 21 * y} x2={40 + (22 + 11 * size) * x} y2={14 + (22 + 11 * size) * y} />; }) : null}
          <circle className="lp-bulb" cx="40" cy="14" r="17" style={{ fill: `color-mix(in srgb, var(--hi) ${Math.min(100, size * 100)}%, var(--shade))` }} />
          <path className={size > 0.5 ? "lp-wire is-dark" : "lp-wire"} d={broken ? "M23 14 L32 7 L36 15 M45 19 L49 9 L57 14 M31 27 L38 20 M44 3 L51 -1" : "M23 14 L31 7 L37 21 L43 7 L49 21 L57 14"} />
        </>
      ) : null}
      {kind === "capacitor" ? (
        <>
          {/* A tank between the plates that fills with voltage, from the plate at the lower one. */}
          {size ? <rect className="lp-charge" x={now > 0 ? 42 - 16 * size : 26} y="3" width={16 * size} height="26" /> : null}
          <path className="lp-line is-plate" d="M26 2 V30 M42 2 V30" />
        </>
      ) : null}
      {kind === "source_v" ? <><circle className="lp-body" cx="22" cy="32" r="18" /><path className="lp-sign" d="M22 19 V29 M17 24 H27 M17 41 H27" /></> : null}
      {kind === "source_i" ? <><circle className="lp-body" cx="22" cy="32" r="18" /><path className="lp-sign" d="M22 21 V42 M16 36 L22 43 L28 36" /></> : null}
      {kind === "diode" ? <><path className={`lp-body${now > 0.02 ? " is-on" : ""}`} d="M18 3 L37 14 L18 25 Z" /><path className="lp-line is-plate" d="M38 3 V25" /></> : null}
      {kind === "switch" ? <><path className="lp-line is-plate" d={closed ? "M16 14 H48" : "M16 14 L45 -3"} /><circle className="lp-pin" cx="16" cy="14" r="3.4" /><circle className="lp-pin" cx="48" cy="14" r="3.4" /></> : null}
      {kind === "ground" ? <path className="lp-line" d="M5 16 H31 M9 22 H27 M13 28 H23" /> : null}
      {dots === null ? null : <path className="lw-dots" d={lead} strokeDasharray={`0.1 ${GAP - 0.1}`} strokeDashoffset={-dots} />}
    </svg>
  );
}
