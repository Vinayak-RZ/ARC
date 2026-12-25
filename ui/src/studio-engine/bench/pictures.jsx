import { useRef } from "react";
import { LineChart } from "../../explore/kit/LineChart.jsx";
import { ticks } from "../../explore/kit/plot.js";
import { brief } from "./fields.js";
import { toLoad, toPoint } from "./smith.js";

/** Axis from the data, ending on round numbers so it does not creep while a value moves. */
function room(values, from = 0) {
  const [lo, hi] = [Math.min(from, ...values), Math.max(...values, from + 1e-12)];
  const t = ticks(lo, hi, 4);
  const step = t[1] - t[0] || hi - lo || 1;
  return [Math.floor(lo / step + 1e-9) * step, Math.ceil(hi / step - 1e-9) * step];
}
const line = (fig, kx = 1, ky = 1) => fig.x.map((x, i) => [x * kx, fig.y[i] * ky]);

function Arrow({ from, to, tone, label, side = 1 }) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const size = Math.hypot(dx, dy);
  if (size < 2) return null;
  const [ux, uy] = [dx / size, dy / size];
  const [bx, by] = [to[0] - ux * 13, to[1] - uy * 13];
  return (
    <g className={`bn-arrow is-${tone}`}>
      <line x1={from[0]} y1={from[1]} x2={bx} y2={by} /><path d={`M${to[0]} ${to[1]}L${bx - uy * 6} ${by + ux * 6}L${bx + uy * 6} ${by - ux * 6}Z`} />
      <text className="cx-note is-strong" x={from[0] + dx * 0.55 - uy * 16 * side} y={from[1] + dy * 0.55 + ux * 20 * side + 4} textAnchor={-uy * side > 0.35 ? "start" : -uy * side < -0.35 ? "end" : "middle"}>{label}</text>
    </g>
  );
}

/** Arrows from one point, or one after another, scaled to fill the frame. `arrows`: [{ from, to, tone, label }] in their own units. */
function Arrows({ arrows, label }) {
  const pts = arrows.flatMap((a) => [a.from, a.to]);
  const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  const s = Math.min(400 / (x1 - x0 || 1), 220 / (y1 - y0 || 1));
  const at = ([x, y]) => [260 + (x - (x0 + x1) / 2) * s, 165 - (y - (y0 + y1) / 2) * s];
  return <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={label}>{arrows.map((a) => <Arrow key={a.label} {...a} from={at(a.from)} to={at(a.to)} />)}</svg>;
}

function OneLine({ out, p }) {
  const low = out.vm_pu < 0.95;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Station at ${p.v_kv} kilovolts, town at ${out.vr_kv.toFixed(2)} kilovolts`}>
      <circle className="bn-ink" cx="80" cy="150" r="32" /><path className="bn-ink" d="M62 150q9 -16 18 0t18 0" />
      <path className="bn-ink is-thick" d="M112 150H360" /><path className="bn-bus" d="M360 104V196" />
      <path className="bn-ink" d="M360 150H430" /><path className="bn-tip" d="M446 150L428 141V159Z" />
      <text className="cx-note" x="236" y="132" textAnchor="middle">{p.r_ohm} + j{p.x_ohm} Ω</text>
      <text className="bn-big" x="80" y="222" textAnchor="middle">{p.v_kv} kV</text><text className="cx-note" x="80" y="244" textAnchor="middle">station</text>
      <text className={`bn-big${low ? " is-low" : ""}`} x="360" y="230" textAnchor="middle">{out.vr_kv.toFixed(2)} kV</text><text className="cx-note" x="360" y="252" textAnchor="middle">town</text>
      <text className="cx-note is-strong" x="456" y="126" textAnchor="middle">{p.p_mw} MW</text><text className="cx-note" x="456" y="184" textAnchor="middle">{String(p.q_mvar).replace("-", "−")} Mvar</text>
    </svg>
  );
}

const RADIUS = 148;
/** Drag the dot to try another load. The sliders do the same from the keyboard. */
function Smith({ p, onMove }) {
  const svg = useRef(null);
  const [cx, cy] = [260, 165];
  const [gr, gi] = toPoint(p.zl_re, p.zl_im, p.z0);
  const drag = (e) => {
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
    const [re, im] = toLoad((q.x - cx) / RADIUS, (cy - q.y) / RADIUS, p.z0);
    onMove({ zl_re: Math.round(re), zl_im: Math.round(im) });
  };
  return (
    <svg ref={svg} className="cx-chart bn-smith" viewBox="0 0 520 330" role="img" aria-label={`Load of ${p.zl_re} and ${p.zl_im} ohms on a Smith chart`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e); }}>
      <clipPath id="bn-smith-disc"><circle cx={cx} cy={cy} r={RADIUS} /></clipPath>
      <g clipPath="url(#bn-smith-disc)">
        {[0.2, 0.5, 1, 2, 5].map((r) => <circle key={r} className="bn-grid" cx={cx + (RADIUS * r) / (1 + r)} cy={cy} r={RADIUS / (1 + r)} />)}
        {[0.2, 0.5, 1, 2, 5].flatMap((x) => [x, -x]).map((x) => <circle key={x} className="bn-grid" cx={cx + RADIUS} cy={cy - RADIUS / x} r={RADIUS / Math.abs(x)} />)}
        <line className="bn-grid" x1={cx - RADIUS} y1={cy} x2={cx + RADIUS} y2={cy} />
      </g>
      <circle className="bn-rim" cx={cx} cy={cy} r={RADIUS} />
      <circle className="bn-same" cx={cx} cy={cy} r={Math.hypot(gr, gi) * RADIUS} />
      <line className="bn-same" x1={cx} y1={cy} x2={cx + gr * RADIUS} y2={cy - gi * RADIUS} />
      <text className="cx-note" x={cx - RADIUS - 8} y={cy + 4} textAnchor="end">short</text><text className="cx-note" x={cx + RADIUS + 8} y={cy + 4}>open</text>
      <text className="cx-note" x={cx} y={cy - RADIUS + 22} textAnchor="middle">coil</text><text className="cx-note" x={cx} y={cy + RADIUS - 14} textAnchor="middle">capacitor</text>
      <circle className="bn-dot" cx={cx + gr * RADIUS} cy={cy - gi * RADIUS} r="9" />
    </svg>
  );
}

/** One arm: a box on a slanted wire, with its name beside it. */
function Arm({ from, to, name, unknown }) {
  const [mx, my] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const turn = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
  const left = mx < 260;
  return (
    <g>
      <line className="bn-ink" x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />
      <rect className={`bn-part${unknown ? " is-unknown" : ""}`} x={mx - 30} y={my - 11} width="60" height="22" rx="4" transform={`rotate(${turn} ${mx} ${my})`} />
      {name.map((t, i) => <text key={t} className="cx-note is-strong" x={mx + (left ? -34 : 34)} y={my + (my < 165 ? -16 : 24) + (i - (my < 165 ? name.length - 1 : 0)) * 17} textAnchor={left ? "end" : "start"}>{t}</text>)}
    </g>
  );
}
function Bridge({ kindId, out, p }) {
  const [top, right, bottom, leftPt] = [[260, 34], [390, 165], [260, 296], [130, 165]];
  const c = brief(p.c3 ?? 0, "F");
  const ohm = (v) => brief(v, "Ω");
  const unit = { Rx: "Ω", Lx: "H", Cx: "F" }[out.unknown_name];
  const arm4 = { maxwell: [`R4 ${ohm(p.r4)}`, `beside C ${c}`], hay: [`R4 ${ohm(p.r4)}`, `then C ${c}`] }[kindId] || [`R4 ${ohm(p.r4)}`];
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Bridge in balance. The unknown is ${brief(out.unknown, unit)}`}>
      <Arm from={leftPt} to={top} name={[`${out.unknown_name} ${brief(out.unknown, unit)}`]} unknown />
      <Arm from={top} to={right} name={[`R2 ${ohm(p.r2)}`]} />
      <Arm from={leftPt} to={bottom} name={[kindId === "schering" ? `C ${c}` : `R3 ${ohm(p.r3)}`]} />
      <Arm from={bottom} to={right} name={arm4} />
      <line className="bn-ink" x1="260" y1="34" x2="260" y2="296" /><circle className="bn-meter" cx="260" cy="165" r="24" /><text className="bn-big" x="260" y="172" textAnchor="middle">0</text>
      <circle className="bn-node" cx="130" cy="165" r="5" /><circle className="bn-node" cx="390" cy="165" r="5" />
      <path className="bn-ink" d="M130 165H84M390 165H436" /><text className="cx-note" x="78" y="169" textAnchor="end">supply</text><text className="cx-note" x="442" y="169">supply</text>
    </svg>
  );
}

function Meter({ kindId, out, p }) {
  const amps = kindId === "ammeter_shunt";
  const r = brief(out.r_ohm, "Ω");
  const coil = <><circle className="bn-meter" cx="340" cy="120" r="34" /><path className="bn-ink" d="M326 134L352 104" /><text className="cx-note is-strong" x="340" y="70" textAnchor="middle">coil {brief(p.rm, "Ω")}</text></>;
  return amps ? (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`A shunt of ${r} beside the meter`}>
      <path className="bn-ink" d="M60 180H200V120H306M374 120H440V180H480" /><path className="bn-ink is-thick" d="M200 180V240H440V180" />
      {coil}<rect className="bn-part is-unknown" x="286" y="226" width="68" height="28" rx="5" />
      <text className="cx-note is-strong" x="320" y="284" textAnchor="middle">shunt {r}</text>
      <text className="cx-note is-strong" x="112" y="166" textAnchor="middle">{brief(p.i_range, "A")}</text><text className="cx-note" x="240" y="106" textAnchor="middle">{brief(p.im_fs, "A")}</text><text className="cx-note" x="236" y="262" textAnchor="middle">the rest</text>
    </svg>
  ) : (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`A resistor of ${r} in line with the meter`}>
      <path className="bn-ink" d="M60 120H140M216 120H306M374 120H470M60 120V230M470 120V230" />{coil}
      <rect className="bn-part is-unknown" x="140" y="106" width="76" height="28" rx="5" /><text className="cx-note is-strong" x="178" y="90" textAnchor="middle">add {r}</text>
      <circle className="bn-node" cx="60" cy="230" r="5" /><circle className="bn-node" cx="470" cy="230" r="5" />
      <text className="bn-big" x="265" y="238" textAnchor="middle">{brief(p.v_range, "V")} at full scale</text>
    </svg>
  );
}

/** The picture for one study. `p` holds the inputs in the model's units, `out` its results. */
export function Picture({ studio, kindId, out, p, onMove }) {
  const fig = out.figures?.[0];
  if (studio === "power") return <OneLine out={out} p={p} />;
  if (studio === "smith") return <Smith p={p} onMove={onMove} />;
  if (studio === "bridge") return <Bridge kindId={kindId} out={out} p={p} />;
  if (studio === "meter") return <Meter kindId={kindId} out={out} p={p} />;
  if (kindId === "induction") {
    const pts = line(fig, 100);
    return <LineChart label="Torque against slip" x={[0, 100]} y={room(pts.map((q) => q[1]))} xLabel="slip (%)" yLabel="torque (N·m)" lines={[{ points: [[0, 0], ...pts] }]} marks={[{ y: out.torque_max_nm, label: "most it can pull" }]} dots={[{ x: p.slip * 100, y: out.torque_nm }]} />;
  }
  if (kindId === "transformer") {
    const pts = line(fig, 100);
    return <LineChart label="Efficiency against load" x={[0, 150]} y={[Math.min(80, Math.floor(Math.min(out.eta_percent, ...pts.map((q) => q[1])) / 10) * 10), 100]} xTicks={[0, 50, 100, 150]} xLabel="load (% of rating)" yLabel="efficiency (%)" lines={[{ points: pts }]} marks={[{ x: out.x_max_efficiency * 100, label: "best" }]} dots={[{ x: p.load_frac * 100, y: out.eta_percent }]} />;
  }
  if (kindId === "synchronous") {
    const [v, e] = fig.vectors.map((q) => [q.re, q.im]);
    return <Arrows label="Voltages of the generator as arrows" arrows={[{ from: [0, 0], to: v, tone: "ink", label: "terminals" }, { from: v, to: e, tone: "second", label: "lost inside" }, { from: [0, 0], to: e, tone: "main", label: "made inside", side: -1 }]} />;
  }
  if (kindId === "dc") {
    const [t, w] = [fig.x.at(-1), fig.y.at(-1)];
    const drop = t ? (fig.y[0] - w) / t : 0;
    const speed = (q) => (Math.max(0, fig.y[0] - drop * q) * 30) / Math.PI;
    return <LineChart label="Speed against load torque" x={[0, 100]} y={room([speed(0)])} xLabel="load torque (N·m)" yLabel="speed (rpm)" lines={[{ points: Array.from({ length: 101 }, (_, i) => [i, speed(i)]) }]} dots={[{ x: t, y: speed(t) }]} />;
  }
  if (kindId === "thevenin") {
    const k = out.isc_a >= 1 ? [1, "A"] : out.isc_a >= 1e-3 ? [1e3, "mA"] : [1e6, "µA"];
    return <LineChart label="Voltage at the terminals against the current taken" x={room([out.isc_a * k[0]])} y={room([out.vth_v])} xLabel={`current you take (${k[1]})`} yLabel="voltage left (V)" lines={[{ points: line(fig, k[0]) }]} dots={[{ x: 0, y: out.vth_v, label: "open" }, { x: out.isc_a * k[0], y: 0, tone: "second" }]} />;
  }
  if (kindId === "load_line") {
    const top = p.vin / p.r_ohm;
    const k = top >= 1 ? [1, "A"] : top >= 1e-3 ? [1e3, "mA"] : [1e6, "µA"];
    const of = (s) => fig.x.map((x, i) => [x, s.y[i] * k[0]]);
    const cut = fig.series[1].y.findIndex((v) => v >= 1.19 * top); // the diode's curve leaves the chart here
    const diode = cut < 0 ? of(fig.series[1]) : [...of(fig.series[1]).slice(0, cut), [fig.x[cut], 2 * top * k[0]]];
    return <LineChart label="Current of the diode and of the resistor" x={[0, p.vin]} y={[0, room([top * k[0]])[1]]} xLabel="voltage on the diode (V)" yLabel={`current (${k[1]})`} lines={[{ points: of(fig.series[0]), tone: "second" }, { points: diode }]} dots={[{ x: out.v_d, y: out.i_a * k[0], label: "both agree" }]} />;
  }
  const lag = Math.atan2(p.x_ohm, p.r_ohm);
  return <Arrows label="Voltage and current as arrows" arrows={[{ from: [0, 0], to: [1, 0], tone: "ink", label: `voltage ${brief(p.v_rms, "V")}`, side: lag < 0 ? 1 : -1 }, { from: [0, 0], to: [0.75 * Math.cos(lag), -0.75 * Math.sin(lag)], tone: "main", label: `current ${brief(out.i_rms_a, "A")}`, side: lag < 0 ? -1 : 1 }]} />;
}
