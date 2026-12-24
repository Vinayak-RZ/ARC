import { useMemo, useRef, useState } from "react";
import { useShared } from "./shared.jsx";
import { linspace, makeSignal } from "../../studio-engine/signals/library.js";
import { exprExtent } from "../../studio-engine/signals/expr.js";
import { numericTransform } from "../../studio-engine/signals/fourier.js";
import {
  analogDesign,
  analogImpulse,
  analogOutput,
  analogWindow,
  gainLabel,
  groupDelay,
  idealGain,
  idealImpulse,
  idealOutput,
  practicalFilter,
  trapzSq,
  zpkAt,
} from "../../studio-engine/signals/filters.js";
import { Plot, fmt } from "./Plot.jsx";
import { CursorReadout, ExprInput, FreqSlider, Segment, Select, Slider, Tex, ViewLayout, texNum, useAnimate, useFreq } from "./parts.jsx";
import { HELP } from "./help.js";

const TYPES = [
  ["lowpass", "Low-pass"],
  ["highpass", "High-pass"],
  ["bandpass", "Band-pass"],
];
const DESIGNS = [
  ["ideal", "Ideal, cut to a window"],
  ["butterworth", "Butterworth"],
  ["chebyshev1", "Chebyshev type I"],
  ["rc", "RC circuit (1st order)"],
  ["rlc", "Series RLC (2nd order)"],
];
const INPUTS = ["u(t)-u(t-2)", "u(t)", "exp(-t)*u(t)", "sin(2*pi*t)*u(t)", "(sin(2*pi*3t)+sin(2*pi*8t))*rect((t-2)/4)"];

// Initial values; they match DEFAULTS["filters"] in src/electrical_engineer/signals_studio/schema.py.
const INIT = {
  type: "lowpass",
  W: 1,
  f0: 3,
  delay: 0,
  length: 8,
  taper: "rect",
  design: "ideal",
  order: 4,
  ripple_db: 1,
  by: "fc",
  Q: 0.707,
  R_ohm: 100,
  L_henry: 0.01,
  C_farad: 1e-6,
  input: "u(t)-u(t-2)",
  f_test: 0,
};

// Worked cases; the MCP tool signals_studio_load_example offers the same ones (schema.py EXAMPLES).
const EXAMPLES = {
  ideal_lowpass: { label: "Ideal low-pass: h(t) starts before t = 0", set: { design: "ideal", type: "lowpass", W: 1, delay: 0, length: 8, taper: "rect" } },
  truncated_causal: { label: "Truncated and delayed by L/2: causal", set: { design: "ideal", type: "lowpass", W: 1, delay: 4, length: 8, taper: "rect" } },
  hamming: { label: "Hamming window: less ripple", set: { design: "ideal", type: "lowpass", W: 1, delay: 4, length: 8, taper: "hamming" } },
  butterworth_4: { label: "Butterworth, 4th order, f_c = 1 Hz: a pulse goes in", set: { design: "butterworth", type: "lowpass", order: 4, W: 1, input: "u(t)-u(t-2)" } },
  chebyshev_4: {
    label: "Chebyshev I, 4th order, 1 dB ripple: sharper, rings more",
    set: { design: "chebyshev1", type: "lowpass", order: 4, ripple_db: 1, W: 1, input: "u(t)-u(t-2)" },
  },
  butterworth_bandpass: {
    label: "Butterworth band-pass 2–4 Hz picks one tone out",
    set: { design: "butterworth", type: "bandpass", order: 3, f0: 3, W: 1, input: "(sin(2*pi*3t)+sin(2*pi*8t))*rect((t-2)/4)" },
  },
  rc_lowpass: { label: "RC low-pass, R = 1 kΩ, C = 159 µF (f_c ≈ 1 Hz)", set: { design: "rc", type: "lowpass", by: "parts", R_ohm: 1000, C_farad: 159e-6, input: "u(t)-u(t-2)" } },
  rlc_bandpass_q5: { label: "Series RLC band-pass, f₀ = 3 Hz, Q = 5", set: { design: "rlc", type: "bandpass", by: "fc", f0: 3, Q: 5, input: "sin(2*pi*3t)*u(t)" } },
  rlc_highpass_parts: {
    label: "Series RLC high-pass from R, L, C",
    set: { design: "rlc", type: "highpass", by: "parts", R_ohm: 10, L_henry: 1, C_farad: 0.01, input: "u(t)", f_test: 1 },
  },
};

const IDEAL_TEX = {
  lowpass: "H(f) = \\mathrm{rect}\\!\\left(\\tfrac{f}{2W}\\right)e^{-j2\\pi f t_d} \\;\\Longleftrightarrow\\; h(t) = 2W\\,\\mathrm{sinc}\\big(2W(t-t_d)\\big)",
  highpass: "H(f) = \\big[1 - \\mathrm{rect}\\!\\left(\\tfrac{f}{2W}\\right)\\big]e^{-j2\\pi f t_d} \\;\\Longleftrightarrow\\; h(t) = \\delta(t-t_d) - 2W\\,\\mathrm{sinc}\\big(2W(t-t_d)\\big)",
  bandpass: "h(t) = 4W\\,\\mathrm{sinc}\\big(2W(t-t_d)\\big)\\cos\\big(2\\pi f_0 (t-t_d)\\big)\\quad(\\text{passband } f_0 \\pm W)",
};

function analogTex(design, type) {
  if (design === "butterworth") return "|H(j\\omega)|^2 = \\dfrac{1}{1 + (\\omega/\\omega_c)^{2N}}";
  if (design === "chebyshev1") return "|H(j\\omega)|^2 = \\dfrac{1}{1 + \\varepsilon^2 T_N^2(\\omega/\\omega_c)},\\quad \\varepsilon^2 = 10^{r/10} - 1";
  if (design === "rc") return type === "lowpass" ? "H(s) = \\dfrac{\\omega_c}{s + \\omega_c},\\ \\ \\omega_c = \\dfrac{1}{RC}" : "H(s) = \\dfrac{s}{s + \\omega_c},\\ \\ \\omega_c = \\dfrac{1}{RC}";
  const num = { lowpass: "\\omega_0^2", highpass: "s^2", bandpass: "(\\omega_0/Q)\\,s" }[type];
  return `H(s) = \\dfrac{${num}}{s^2 + (\\omega_0/Q)s + \\omega_0^2},\\ \\ \\omega_0 = \\dfrac{1}{\\sqrt{LC}},\\ Q = \\dfrac{1}{R}\\sqrt{\\dfrac{L}{C}}`;
}

/** Value of a sampled trace at t, straight between samples; 0 outside. */
function sampleAt(ts, ys, t) {
  const n = ts.length;
  if (n < 2 || t < ts[0] || t > ts[n - 1]) return 0;
  const k = Math.min(n - 2, Math.max(0, Math.floor(((t - ts[0]) / (ts[n - 1] - ts[0])) * (n - 1))));
  const a = (t - ts[k]) / (ts[k + 1] - ts[k] || 1);
  return ys[k] + a * (ys[k + 1] - ys[k]);
}

export function FiltersView() {
  const [type, setType] = useShared("type", INIT.type);
  const [W, setW] = useShared("W", INIT.W);
  const [f0, setF0] = useShared("f0", INIT.f0);
  const [delay, setDelay] = useShared("delay", INIT.delay);
  const [L, setL] = useShared("length", INIT.length);
  const [taper, setTaper] = useShared("taper", INIT.taper);
  const [design, setDesignRaw] = useShared("design", INIT.design);
  const [order, setOrder] = useShared("order", INIT.order);
  const [rippleDb, setRipple] = useShared("ripple_db", INIT.ripple_db);
  const [by, setBy] = useShared("by", INIT.by);
  const [Q, setQ] = useShared("Q", INIT.Q);
  const [R, setR] = useShared("R_ohm", INIT.R_ohm);
  const [Lh, setLh] = useShared("L_henry", INIT.L_henry);
  const [C, setC] = useShared("C_farad", INIT.C_farad);
  const [input, setInput] = useShared("input", INIT.input);
  const [fTest, setFTest] = useShared("f_test", INIT.f_test);
  const setters = {
    type: setType,
    W: setW,
    f0: setF0,
    delay: setDelay,
    length: setL,
    taper: setTaper,
    design: setDesignRaw,
    order: setOrder,
    ripple_db: setRipple,
    by: setBy,
    Q: setQ,
    R_ohm: setR,
    L_henry: setLh,
    C_farad: setC,
    input: setInput,
    f_test: setFTest,
  };
  const { k, axis, sym, u } = useFreq();
  const ideal = design === "ideal";
  const edges = design === "butterworth" || design === "chebyshev1";
  const bandEdges = edges && type === "bandpass";
  // Keep to combinations the server accepts: no RC band-pass, and band-pass edges f0 ± W above 0.
  const setDesign = (d) => {
    setDesignRaw(d);
    if (d === "rc" && type === "bandpass") setType("lowpass");
    if ((d === "butterworth" || d === "chebyshev1") && type === "bandpass" && !(W < f0)) setW(Math.round((f0 / 3) * 100) / 100);
  };
  const setTypeSafe = (t) => {
    setType(t);
    if (t === "bandpass" && edges && !(W < f0)) setW(Math.round((f0 / 3) * 100) / 100);
  };

  // Start: slide the delay from 0 to L/2 and back, so the window walks out of t < 0 (ideal design).
  const clock = useRef(0);
  useAnimate((dt) => {
    if (!ideal) return;
    clock.current += dt;
    setDelay(Math.round(100 * (L / 4) * (1 - Math.cos((2 * Math.PI * clock.current) / 8))) / 100);
  });

  const x = useMemo(() => makeSignal("custom", { expr: input }), [input]);
  const extent = useMemo(() => exprExtent(input).extent, [input]);
  const sys = useMemo(() => {
    if (ideal) return null;
    try {
      return analogDesign({ design, type, W, f0, order, ripple_db: rippleDb, by, Q, R_ohm: R, L_henry: Lh, C_farad: C });
    } catch {
      return null;
    }
  }, [ideal, design, type, W, f0, order, rippleDb, by, Q, R, Lh, C]);
  const p = useMemo(() => (ideal ? practicalFilter({ type, W, f0, td: delay, L, taper }) : null), [ideal, type, W, f0, delay, L, taper]);
  const io = useMemo(() => {
    if (ideal) return idealOutput({ type, W, f0, td: delay, L, taper }, x, extent);
    if (!sys) return null;
    const ts = analogWindow(sys, extent);
    const xs = ts.map(x);
    return { tx: ts, x: xs, ty: ts, y: analogOutput(sys, ts, xs) };
  }, [ideal, sys, type, W, f0, delay, L, taper, x, extent]);

  const fBand = ideal || bandEdges ? (type === "bandpass" ? f0 + W : W) : sys ? sys.fRef : W;
  const fMax = 2.5 * fBand;
  const fs = useMemo(() => linspace(0, fMax, 801), [fMax]);
  const Hf = useMemo(() => (ideal ? (v) => p.H(v) : sys ? (v) => zpkAt(sys, v) : () => [0, 0]), [ideal, p, sys]);
  const gain = useMemo(() => fs.map((v) => Math.hypot(...Hf(v))), [fs, Hf]);
  const tau = useMemo(() => fs.map((v) => (ideal ? delay : sys ? groupDelay(sys, v) : 0)), [ideal, sys, fs, delay]);
  const spectrum = useMemo(() => {
    if (!io) return { fx: [], X: [], Y: [] };
    const X = numericTransform(x, io.tx[0], io.tx[io.tx.length - 1]);
    const fx = linspace(0, fMax, 301);
    const Xm = fx.map((v) => Math.hypot(...X(v)));
    return { fx, X: Xm, Y: fx.map((v, i) => Xm[i] * Math.hypot(...Hf(v))) };
  }, [io, x, fMax, Hf]);

  // Cursors: time on the input/output plot, frequency on |H| and τ. Local to this browser.
  const [tCur, setTCur] = useState(null);
  const [fCur, setFCur] = useState(null);
  const tRange = io ? [Math.min(io.tx[0], io.ty[0]), Math.max(io.tx[io.tx.length - 1], io.ty[io.ty.length - 1])] : [0, 1];
  const tc = Math.min(tRange[1], Math.max(tRange[0], tCur ?? (extent[0] + extent[1]) / 2));
  const fc = Math.min(fMax, Math.max(0, fCur ?? fBand));
  const tStep = 10 ** Math.floor(Math.log10((tRange[1] - tRange[0]) / 400 || 1));
  const fStep = 10 ** Math.floor(Math.log10(fMax / 400 || 1));

  // Readouts: same ids, order and checks as _filters in compute.py.
  const yPeak = io ? io.y.reduce((m, v) => Math.max(m, Math.abs(v)), 0) : 0;
  const yEnergy = io ? trapzSq(io.ty, io.y) : 0;
  const gdLabel = fTest === 0 ? "Group delay at DC" : `Group delay at ${fmt(fTest)} Hz`;
  const causal = delay - L / 2 >= -1e-9;
  let readouts;
  if (ideal) {
    const edge = 2 / L;
    const inPass = (v) => (type === "lowpass" ? v < W - edge : type === "highpass" ? v > W + edge : Math.abs(v - f0) < W - edge);
    const inStop = (v) => (type === "lowpass" ? v > W + edge : type === "highpass" ? v < W - edge : Math.abs(v - f0) > W + edge);
    const ripple = Math.max(0, ...fs.map((v, i) => (inPass(v) ? Math.abs(gain[i] - 1) : 0)));
    const stop = Math.max(0, ...fs.map((v, i) => (inStop(v) ? gain[i] : 0)));
    const checkParams = { kind: type, W, f0, delay, length: L, taper };
    const why = "Trapezoid convolution of x(t) with the truncated h(t); no solver covers the windowed filter's output.";
    readouts = [
      { id: "causal", label: "Causal", value: causal, solver: "windowed_filter_response", key: "causal", params: checkParams },
      { id: "need", label: "Delay needed", value: L / 2, unit: "s", reason: "Half the window length." },
      { id: "ripple", label: "Passband ripple", value: ripple, solver: "windowed_filter_response", params: checkParams, rel_tol: 2e-3 },
      { id: "stop", label: "Stopband peak |H|", value: stop, solver: "windowed_filter_response", key: "stop_peak", params: checkParams, rel_tol: 2e-3 },
      { id: "gd", label: gdLabel, value: delay, unit: "s", reason: "ĥ(t) is symmetric about t_d, so the phase is linear and every frequency is delayed by t_d." },
      { id: "ypk", label: "Output peak |y|", value: yPeak, reason: why },
      { id: "ey", label: "Output energy ∫y² dt", value: yEnergy, reason: why },
    ];
  } else if (sys && io) {
    const check = {
      design,
      kind: type,
      W,
      f0,
      order,
      ripple_db: rippleDb,
      by,
      Q,
      R_ohm: R,
      L_henry: Lh,
      C_farad: C,
      f_test: fTest,
      expr: input,
      t0: io.tx[0],
      t1: io.tx[io.tx.length - 1],
      n_points: io.tx.length,
    };
    const solver = "analog_filter_response";
    readouts = [
      ...(design === "rc" ? [{ id: "fc", label: "Cutoff f_c", value: sys.fRef, unit: "Hz", solver, key: "f3db_hz", params: check, rel_tol: 1e-6 }] : []),
      ...(design === "rlc"
        ? [
            { id: "fc", label: "Resonance f₀", value: sys.fRef, unit: "Hz", solver, key: "f_res_hz", params: check, rel_tol: 1e-6 },
            { id: "q", label: "Q", value: sys.Q, reason: "Q = √(L/C)/R for a series RLC; set by you when the filter is given by f₀ and Q." },
          ]
        : []),
      { id: "hc", label: gainLabel({ design, type }), value: 20 * Math.log10(Math.hypot(...zpkAt(sys, sys.fRef))), unit: "dB", solver, key: "gain_db", params: check, rel_tol: 1e-6 },
      { id: "gd", label: gdLabel, value: groupDelay(sys, fTest), unit: "s", solver, key: "group_delay_s", params: check, rel_tol: 1e-4 },
      { id: "ypk", label: "Output peak |y|", value: yPeak, solver, key: "y_peak", params: check, rel_tol: 1e-4 },
      { id: "ey", label: "Output energy ∫y² dt", value: yEnergy, solver, key: "y_energy", params: check, rel_tol: 1e-4 },
    ];
  } else {
    readouts = [{ id: "hc", label: "|H|", value: null, reason: "These values don't make a filter: see the note." }];
  }

  const tView = [Math.min(-0.15 * L, delay - L), Math.max(delay + L, 0.15 * L)];
  const hPlot = ideal ? (
    <Plot
      xLabel="t (s)"
      yLabel="h(t)"
      height={170}
      xDomain={tView}
      bands={[{ from: tView[0], to: 0, style: "warn" }]}
      markers={[{ x: 0, label: "t = 0" }, ...(type === "highpass" ? [{ x: delay, label: "δ(t − t_d)", style: "secondary" }] : [])]}
      series={[
        { id: "ideal", label: "ideal h(t)", style: "muted", points: linspace(tView[0], tView[1], 1601).map((t) => [t, idealImpulse(type, W, f0, delay)(t)]) },
        { id: "real", label: `truncated ĥ(t), ${taper === "hamming" ? "Hamming" : "rectangular"} window`, style: "primary", points: p.ts.map((t, i) => [t, p.h[i]]) },
      ]}
      ariaLabel="Ideal and truncated impulse responses; shaded where t < 0"
    />
  ) : sys && io ? (
    <Plot
      xLabel="t (s)"
      yLabel="h(t)"
      height={170}
      markers={sys.zeros.length === sys.poles.length ? [{ x: 0, label: `${fmt(sys.gain)}·δ(t)`, style: "secondary" }] : []}
      series={[{ id: "h", label: "h(t), inverse Laplace transform of H(s)", style: "primary", points: linspace(0, Math.min(io.tx[io.tx.length - 1], 8 / Math.min(...sys.poles.map(([re]) => -re))), 801).map((t) => [t, analogImpulse(sys, t)]) }]}
      ariaLabel="Impulse response h of t of the practical filter"
    />
  ) : null;

  const note = ideal
    ? causal
      ? `Delayed by at least L/2, the truncated h(t) is zero for t < 0, so it can be built. The cost: a delay of ${fmt(delay)} s, and ${taper === "rect" ? "ripple near the band edge from the hard cut (Gibbs)" : "a wider transition band, traded for much less ripple"}.`
      : "The ideal filter's h(t) starts before t = 0: it would respond before the impulse arrives, so no real system can be the ideal filter. Delay it by L/2 to make the truncated one causal."
    : !sys
      ? "These values don't make a filter. A band-pass needs W below f₀, and an RC circuit has no band-pass."
      : design === "chebyshev1"
        ? `Chebyshev I: |H| ripples by ${fmt(rippleDb)} dB in the passband and falls faster than a Butterworth of the same order, so its output rings more. The group-delay peak near the edge is that ringing.`
        : design === "butterworth"
          ? `Butterworth: maximally flat, 3 dB down at the cutoff, falling at ${20 * order} dB per decade. Higher orders cut sharper but delay and ring more.`
          : design === "rc"
            ? "A first-order RC: one pole at −1/RC, 3 dB down at f_c = 1/(2πRC), and a group delay of RC at DC."
            : `A series RLC: two ${Q > 0.5 || sys.Q > 0.5 ? "complex poles, so it rings" : "real poles, so it does not ring"}; Q = ${fmt(sys.Q)}. |H| at f₀ is ${type === "bandpass" ? "1" : "Q"}.`;

  return (
    <ViewLayout
      help={ideal ? HELP.filters : HELP.filters_practical}
      formula={
        ideal ? (
          <>
            <Tex block tex={IDEAL_TEX[type]} />
            <div className="ss-formula-row">
              <Tex tex={`\\hat h(t) = h(t)\\,w(t),\\ \\ w = ${taper === "hamming" ? "0.54 + 0.46\\cos\\frac{2\\pi(t-t_d)}{L}" : "1"}\\ \\text{for } |t - t_d| \\le \\tfrac{L}{2} = ${texNum(L / 2)}\\ \\text{s}`} />
              <Tex tex={`\\text{causal} \\iff t_d \\ge \\tfrac{L}{2}:\\ ${texNum(delay)} ${causal ? "\\ge" : "<"} ${texNum(L / 2)}`} />
            </div>
          </>
        ) : (
          <>
            <Tex block tex={analogTex(design, type)} />
            <div className="ss-formula-row">
              <Tex tex={"y(t) = (h * x)(t),\\quad Y(f) = H(f)\\,X(f),\\quad \\tau_g(\\omega) = -\\frac{d\\varphi}{d\\omega}"} />
            </div>
          </>
        )
      }
      note={note}
      inspector={
        <>
          <Select
            label="Course example"
            value=""
            options={[["", "Choose an example…"], ...Object.entries(EXAMPLES).map(([id, e]) => [id, e.label])]}
            onChange={(id) => {
              const e = EXAMPLES[id];
              if (!e) return;
              for (const [key, v] of Object.entries(e.set)) setters[key](v);
            }}
          />
          <Select label="Design" value={design} options={DESIGNS} onChange={setDesign} />
          <Select label="Filter" value={type} options={design === "rc" ? TYPES.filter(([id]) => id !== "bandpass") : TYPES} onChange={setTypeSafe} />
          {design === "rc" || design === "rlc" ? (
            <Segment
              label="Set by"
              value={by}
              options={[
                ["fc", design === "rc" ? "Cutoff f_c" : "f₀ and Q"],
                ["parts", design === "rc" ? "R and C" : "R, L and C"],
              ]}
              onChange={setBy}
            />
          ) : null}
          {(design === "rc" || design === "rlc") && by === "parts" ? (
            <fieldset className="ss-group">
              <legend>Components</legend>
              <Slider label="Resistance R" value={R} min={1} max={10000} step={1} unit="Ω" positive onChange={setR} />
              {design === "rlc" ? <Slider label="Inductance L" value={Lh} min={0.001} max={10} step={0.001} unit="H" positive onChange={setLh} /> : null}
              {C >= 1e-3 ? (
                <Slider label="Capacitance C" value={C * 1e3} min={1} max={1000} step={0.1} unit="mF" positive onChange={(v) => setC(v / 1e3)} />
              ) : (
                <Slider label="Capacitance C" value={C * 1e6} min={0.1} max={1000} step={0.1} unit="µF" positive onChange={(v) => setC(v / 1e6)} />
              )}
            </fieldset>
          ) : (
            <>
              {design === "rlc" && type === "bandpass" ? null : (
                <FreqSlider
                  label={type === "bandpass" ? "Half-width W" : design === "rlc" ? "Resonance f₀" : "Cutoff W"}
                  value={W}
                  min={0.1}
                  max={bandEdges ? Math.max(0.1, f0 * 0.95) : 10}
                  hi={bandEdges ? f0 - 1e-6 : Infinity}
                  step={0.05}
                  positive
                  onChange={setW}
                />
              )}
              {type === "bandpass" ? <FreqSlider label="Centre f₀" value={f0} min={0.5} max={20} lo={bandEdges ? W + 1e-6 : -Infinity} step={0.1} positive onChange={setF0} /> : null}
              {design === "rlc" ? <Slider label="Quality factor Q" value={Q} min={0.1} max={20} step={0.01} positive onChange={setQ} /> : null}
            </>
          )}
          {edges ? <Slider label="Order N" value={order} min={1} max={8} lo={1} hi={8} step={1} integer onChange={(v) => setOrder(Math.round(v))} /> : null}
          {design === "chebyshev1" ? <Slider label="Passband ripple" value={rippleDb} min={0.1} max={6} step={0.1} unit="dB" positive onChange={setRipple} /> : null}
          {ideal ? (
            <fieldset className="ss-group">
              <legend>Make it practical</legend>
              <Slider label="Window length L" value={L} min={0.5} max={20} step={0.1} unit="s" positive onChange={setL} />
              <Slider label="Delay t_d" value={delay} min={-2} max={10} step={0.05} unit="s" onChange={setDelay} />
              <button type="button" className="ss-button" onClick={() => setDelay(L / 2)}>
                Make causal: t_d = L/2
              </button>
              <Select
                label="Window"
                value={taper}
                options={[
                  ["rect", "Rectangular (plain cut)"],
                  ["hamming", "Hamming (smooth)"],
                ]}
                onChange={setTaper}
              />
            </fieldset>
          ) : null}
          <fieldset className="ss-group">
            <legend>Input signal</legend>
            <ExprInput label="Input x(t)" value={input} onChange={setInput} starters={INPUTS} />
            <FreqSlider label="Group delay at" value={fTest} min={0} max={Math.max(1, fMax)} lo={0} step={0.05} onChange={setFTest} />
          </fieldset>
        </>
      }
      readouts={readouts}
    >
      {hPlot}
      <Plot
        xLabel={axis}
        yLabel="|H|"
        height={170}
        xDomain={[0, fMax * k]}
        onDragX={(v) => setFCur(v / k)}
        markers={[{ x: fc * k }, ...(!ideal && sys ? [{ x: sys.fRef * k, label: design === "rlc" ? `${sym}₀` : bandEdges ? "edge" : `${sym}_c`, style: "secondary" }] : [])]}
        series={[
          ...(ideal ? [{ id: "ideal", label: "ideal |H|", style: "muted", points: fs.map((v) => [v * k, idealGain(type, W, f0, v)]) }] : []),
          { id: "real", label: ideal ? "practical |H|" : "|H|", style: "primary", points: fs.map((v, i) => [v * k, gain[i]]) },
        ]}
        ariaLabel={`Gain |H| against ${sym}`}
      />
      <Plot
        xLabel={axis}
        yLabel="τ (s)"
        height={140}
        xDomain={[0, fMax * k]}
        onDragX={(v) => setFCur(v / k)}
        markers={[{ x: fc * k }]}
        series={[{ id: "tau", label: "group delay τ = −dφ/dω", style: "primary", points: fs.map((v, i) => [v * k, tau[i]]) }]}
        ariaLabel={`Group delay against ${sym}`}
      />
      <CursorReadout
        label={`Frequency cursor on |H| and the group delay, ${u}`}
        symbol={sym}
        unit={u}
        value={fc * k}
        min={0}
        max={fMax * k}
        step={fStep * k}
        onChange={(v) => setFCur(v / k)}
        items={[
          { label: "|H|", value: Math.hypot(...Hf(fc)) },
          { label: "|H| in dB", value: 20 * Math.log10(Math.hypot(...Hf(fc))) },
          { label: "τ", value: ideal ? delay : sys ? groupDelay(sys, fc) : 0, unit: "s" },
        ]}
      />
      {io ? (
        <>
          <Plot
            xLabel="t (s)"
            height={180}
            xDomain={tRange}
            onDragX={setTCur}
            markers={[{ x: tc }]}
            series={[
              { id: "x", label: "input x(t)", style: "muted", points: io.tx.map((t, i) => [t, io.x[i]]) },
              { id: "y", label: "output y(t)", style: "primary", points: io.ty.map((t, i) => [t, io.y[i]]) },
            ]}
            ariaLabel="Input x of t and the filter's output y of t"
          />
          <CursorReadout
            label="Cursor on x(t) and y(t), in seconds"
            unit="s"
            value={tc}
            min={tRange[0]}
            max={tRange[1]}
            step={tStep}
            onChange={setTCur}
            items={[
              { label: "x(t)", value: x(tc) },
              { label: "y(t)", value: sampleAt(io.ty, io.y, tc) },
            ]}
          />
          <Plot
            xLabel={axis}
            yLabel="|X|, |Y|"
            height={150}
            xDomain={[0, fMax * k]}
            series={[
              { id: "X", label: `|X(${sym})|`, style: "muted", points: spectrum.fx.map((v, i) => [v * k, spectrum.X[i]]) },
              { id: "Y", label: `|Y(${sym})| = |H|·|X|`, style: "primary", points: spectrum.fx.map((v, i) => [v * k, spectrum.Y[i]]) },
            ]}
            ariaLabel="Spectra of the input and the output"
          />
        </>
      ) : null}
    </ViewLayout>
  );
}
