import { useMemo, useState } from "react";
import { useShared } from "./shared.jsx";
import { linspace } from "../../studio-engine/signals/library.js";
import { exprFn } from "../../studio-engine/signals/expr.js";
import { trapz } from "../../studio-engine/signals/convolve.js";
import { dtft, dtfs, discretePeriod } from "../../studio-engine/signals/discrete.js";
import { Plot, fmt } from "./Plot.jsx";
import { ExprInput, Select, Slider, Tex, Toggle, ViewLayout, texNum, texText, useAnimate, wrap } from "./parts.jsx";
import { HELP } from "./help.js";
import { dcGainZ, freqZ, impulseZ, lfilter, radius, roots, rootsText, tryParse, zSystemFromText } from "../../studio-engine/signals/zdomain.js";
import { dftModel } from "../../studio-engine/signals/dft.js";
import { CursorReading, Segment, SystemInput, ZPlane } from "./SystemParts.jsx";

const PI = Math.PI;
const STARTERS = ["0.8^n*u(n)", "u(n+2)-u(n-3)", "cos(pi*n/4)", "delta(n)", "(-0.5)^n*u(n)", "n*0.9^n*u(n)"];

// Worked examples; the MCP tool signals_studio_load_example offers the same ones.
const EXAMPLES = {
  exp_0_8: { label: "0.8ⁿ u[n]", set: { mode: "dtft", expr: "0.8^n*u(n)", periodic: false, n0: -5, n1: 30 } },
  pulse_5: { label: "5-sample pulse u[n+2] − u[n−3]", set: { mode: "dtft", expr: "u(n+2)-u(n-3)", periodic: false, n0: -10, n1: 10 } },
  cos_pi_4: { label: "cos(πn/4), period 8", set: { mode: "dtft", expr: "cos(pi*n/4)", periodic: true, N0: 8, omega0: PI / 4 } },
  cos_1: { label: "cos(n): not periodic", set: { mode: "dtft", expr: "cos(n)", periodic: false, n0: 0, n1: 40, omega0: 1 } },
  z_exp_0_8: { label: "H(z) = 1/(1 − 0.8z⁻¹): h[n] = 0.8ⁿu[n]", set: { mode: "z", z_source: "hz", hz: "1/(1-0.8z^-1)", z_n: 3, z_omega: PI / 4 } },
  z_two_poles: { label: "H(z) = (z+1)/(z² − 0.5z + 0.06): poles 0.2, 0.3", set: { mode: "z", z_source: "hz", hz: "(z+1)/(z^2-0.5z+0.06)", z_n: 2, z_omega: PI / 2 } },
  z_resonator: { label: "Resonator: poles 0.9e^(±jπ/4)", set: { mode: "z", z_source: "hz", hz: "1/(1-1.2728z^-1+0.81z^-2)", z_n: 4, z_omega: PI / 4 } },
  z_unstable: { label: "Unstable: y[n] = 1.1y[n−1] + x[n]", set: { mode: "z", z_source: "diff", diff_eq: "y[n] = 1.1y[n-1] + x[n]", z_n: 5 } },
  diff_average: {
    label: "3-point moving average: y[n] = (x[n]+x[n−1]+x[n−2])/3",
    set: { mode: "z", z_source: "diff", diff_eq: "y[n] = (x[n] + x[n-1] + x[n-2])/3", z_n: 1, z_omega: (2 * PI) / 3 },
  },
  dft_zero_pad: { label: "DFT of 0.8ⁿ: 8 samples padded to N = 32", set: { mode: "dft", expr: "0.8^n*u(n)", dft_L: 8, dft_N: 32 } },
  dft_cos_bins: { label: "cos(2π·0.1n), 20 samples: N = 20 vs padded", set: { mode: "dft", expr: "cos(2*pi*0.1*n)", dft_L: 20, dft_N: 128 } },
};

const MODES = [
  ["dtft", "DTFT / DTFS"],
  ["z", "Z-transform"],
  ["dft", "DFT / FFT"],
];
const HZ_STARTERS = ["1/(1-0.5z^-1)", "(z+1)/(z^2-0.5z+0.06)", "(1+z^-1)/2", "1/(1-1.2728z^-1+0.81z^-2)", "z/(z-1)"];
const DIFF_STARTERS = ["y[n] = 0.5y[n-1] + x[n]", "y[n] = (x[n] + x[n-1] + x[n-2])/3", "y[n] - 0.9y[n-1] = x[n] - x[n-1]", "y[n] = y[n-1] + x[n]"];
const checkHz = (t) => tryParse(zSystemFromText, "hz", t).error || "";
const checkDiff = (t) => tryParse(zSystemFromText, "diff", t).error || "";
const Z_OMEGA = linspace(-PI, PI, 601);

const OMEGA_TICKS = linspace(-2 * PI, 2 * PI, 1201);

export function DiscreteView() {
  const [expr, setExpr] = useShared("expr", "0.8^n*u(n)");
  const [n0, setN0] = useShared("n0", -5);
  const [n1, setN1] = useShared("n1", 30);
  const [periodic, setPeriodic] = useShared("periodic", false);
  const [N0, setN0p] = useShared("N0", 8);
  const [omega0, setOmega0] = useShared("omega0", PI / 4);
  const [mode, setMode] = useShared("mode", "dtft");
  const [zSource, setZSource] = useShared("z_source", "hz");
  const [hz, setHz] = useShared("hz", "1/(1-0.5z^-1)");
  const [diffEq, setDiffEq] = useShared("diff_eq", "y[n] = 0.5y[n-1] + x[n]");
  const [zN, setZN] = useShared("z_n", 3);
  const [zOmega, setZOmega] = useShared("z_omega", PI / 4);
  const [dftL, setDftL] = useShared("dft_L", 8);
  const [dftN, setDftN] = useShared("dft_N", 32);
  const setters = {
    expr: setExpr,
    n0: setN0,
    n1: setN1,
    periodic: setPeriodic,
    N0: setN0p,
    omega0: setOmega0,
    mode: setMode,
    z_source: setZSource,
    hz: setHz,
    diff_eq: setDiffEq,
    z_n: setZN,
    z_omega: setZOmega,
    dft_L: setDftL,
    dft_N: setDftN,
  };
  const exampleSelect = (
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
  );
  const modeSwitch = <Segment label="Analysis" value={mode} options={MODES} onChange={setMode} />;
  const zModel = useMemo(() => {
    if (mode !== "z") return null;
    const { sys, error } = tryParse(zSystemFromText, zSource, zSource === "diff" ? diffEq : hz);
    if (!sys) return { error };
    const poles = roots(sys.den);
    return { ...sys, poles, zeros: roots(sys.num), rmax: radius(poles) };
  }, [mode, zSource, hz, diffEq]);
  const dft = useMemo(() => (mode === "dft" && dftN >= dftL ? dftModel(expr, dftL, dftN) : null), [mode, expr, dftL, dftN]);
  // Start: a cursor sweeps Ω across one period, −π to π.
  const [cursor, setCursor] = useState(0);
  useAnimate((dt) => setCursor((c) => wrap(c + (dt * 2 * PI) / 6, -PI, PI)));

  const g = useMemo(() => {
    const { fn } = exprFn(expr, "n");
    return fn ? (n) => (Number.isFinite(fn(n)) ? fn(n) : 0) : () => 0;
  }, [expr]);
  const value = useMemo(() => (periodic ? (n) => g(((n % N0) + N0) % N0) : g), [periodic, g, N0]);
  const ns = useMemo(() => Array.from({ length: n1 - n0 + 1 }, (_, i) => n0 + i), [n0, n1]);
  const xs = useMemo(() => ns.map(value), [ns, value]);

  const X = useMemo(() => (periodic || mode !== "dtft" ? null : OMEGA_TICKS.map((w) => dtft(ns, xs, w))), [periodic, ns, xs, mode]);
  const mag = X ? X.map(([re, im]) => Math.hypot(re, im)) : [];
  const peak = Math.max(0, ...mag);
  const phase = X ? X.map(([re, im], i) => (mag[i] > 1e-2 * peak ? Math.atan2(im, re) : NaN)) : [];
  const period = useMemo(() => Array.from({ length: N0 }, (_, n) => g(n)), [g, N0]);
  const D = useMemo(() => (periodic ? dtfs(period) : null), [periodic, period]);

  const energy = xs.reduce((s, v) => s + v * v, 0);
  const inPeriod = OMEGA_TICKS.map((w, i) => [w, mag[i]]).filter(([w]) => w >= -PI && w <= PI);
  const parseval = X ? trapz(inPeriod.map(([w]) => w), inPeriod.map(([, m]) => m * m)) / (2 * PI) : NaN;
  const tailBig = !periodic && Math.abs(xs[xs.length - 1]) > 1e-2 * Math.max(...xs.map(Math.abs));
  const per = discretePeriod(omega0);
  const atCursor = periodic ? null : Math.hypot(...dtft(ns, xs, cursor));
  const strongest = D ? D.slice(1, Math.floor(N0 / 2) + 1).reduce((best, d) => (d.mag > best.mag + 1e-12 ? d : best), { r: 1, mag: -1 }) : null;

  const readouts = periodic
    ? [
        { id: "N0", label: "Period N₀", value: N0, reason: "Set by you; x[0..N₀−1] repeats." },
        { id: "pw", label: "Power (1/N₀)Σ|x|²", value: period.reduce((s, v) => s + v * v, 0) / N0, reason: "Average over one period." },
        { id: "pd", label: "Σ|D_r|² (Parseval)", value: D.reduce((s, d) => s + d.mag ** 2, 0), reason: "Should equal the power." },
        {
          id: "r",
          label: "Strongest harmonic r",
          value: strongest.r,
          solver: "dft_spectrum",
          params: { samples: period, fs_hz: N0 },
        },
      ]
    : [
        { id: "x0", label: "X at Ω = 0: Σ x[n]", value: xs.reduce((s, v) => s + v, 0), reason: "DTFT at Ω = 0, summed over the samples shown." },
        { id: "e", label: "Energy Σ|x[n]|²", value: energy, reason: "Over the samples shown." },
        { id: "pv", label: "(1/2π)∫|X|² dΩ", value: parseval, reason: "Parseval over one period, −π to π; should match the energy." },
        { id: "cur", label: `|X| at Ω = ${fmt(cursor, 2)}`, value: atCursor, reason: "Press Start to sweep Ω." },
      ];
  readouts.push({
    id: "per",
    label: `cos(${fmt(omega0, 3)}n) periodic?`,
    value: per.periodic,
    text: per.periodic ? `yes, N₀ = ${per.N0}` : "no",
    reason: "Periodic only when Ω₀/2π = m/N₀ is a ratio of whole numbers (checked up to N₀ = 1000).",
  });

  if (mode === "z") return <ZTransform {...{ zModel, zSource, setZSource, hz, setHz, diffEq, setDiffEq, zN, setZN, zOmega, setZOmega, exampleSelect, modeSwitch }} />;
  if (mode === "dft") return <DftView {...{ dft, expr, setExpr, dftL, setDftL, dftN, setDftN, exampleSelect, modeSwitch }} />;

  return (
    <ViewLayout
      help={HELP.discrete}
      formula={
        <>
          <Tex
            block
            tex={
              periodic
                ? `x[n] = \\sum_{r=0}^{N_0-1} \\mathcal{D}_r\\,e^{jr\\Omega_0 n},\\quad \\mathcal{D}_r = \\frac{1}{N_0}\\sum_{n=0}^{N_0-1} x[n]\\,e^{-jr\\Omega_0 n},\\quad \\Omega_0 = \\frac{2\\pi}{${N0}}`
                : `X(e^{j\\Omega}) = \\sum_{n=-\\infty}^{\\infty} x[n]\\,e^{-j\\Omega n}\\quad(\\text{periodic in } \\Omega \\text{ with period } 2\\pi)`
            }
          />
          <div className="ss-formula-row">
            <Tex tex={`x[n] = \\texttt{${texText(expr)}}${periodic ? `,\\ 0 \\le n < ${N0},\\ \\text{repeated}` : `,\\ ${n0} \\le n \\le ${n1}`}`} />
            <Tex tex={`\\cos(\\Omega_0 n),\\ \\Omega_0 = ${texNum(omega0, 4)}:\\ ${per.periodic ? `\\tfrac{\\Omega_0}{2\\pi} = \\tfrac{${per.m}}{${per.N0}},\\ N_0 = ${per.N0}` : "\\tfrac{\\Omega_0}{2\\pi}\\ \\text{not rational: not periodic}"}`} />
          </div>
        </>
      }
      note={
        periodic
          ? "A periodic sequence has a line spectrum: N₀ coefficients D_r, repeating every N₀ (one period of Ω is 2π)."
          : tailBig
            ? "x[n] hasn't died out by the last n shown, so this is the DTFT of the shown samples only. Raise the last n."
            : "The DTFT repeats every 2π in Ω (shaded: one period, −π to π). Ω = π is the fastest a sequence can change."
      }
      inspector={
        <>
          {modeSwitch}
          {exampleSelect}
          <ExprInput label="Sequence x[n]" variable="n" value={expr} onChange={setExpr} starters={STARTERS} />
          <Toggle label="Periodic: repeat x[0..N₀−1] (DTFS)" checked={periodic} onChange={setPeriodic} />
          {periodic ? <Slider label="Period N₀" value={N0} min={2} max={32} step={1} integer lo={2} hi={64} onChange={setN0p} /> : null}
          <Slider label="First n" value={n0} min={-40} max={0} step={1} integer lo={-10000} hi={n1 - 1} onChange={setN0} />
          <Slider label="Last n" value={n1} min={5} max={100} step={1} integer lo={n0 + 1} hi={n0 + 399} onChange={setN1} />
          <fieldset className="ss-group">
            <legend>Is cos(Ω₀n) periodic?</legend>
            <Slider label="Ω₀" value={omega0} min={0} max={PI} step={0.01} unit="rad" lo={0} onChange={setOmega0} />
            <p className="ss-hint">Type pi/4 or 3pi/5 (periodic) or 1 (not): a sampled sinusoid repeats only if Ω₀/2π is a fraction.</p>
          </fieldset>
        </>
      }
      readouts={readouts}
    >
      <Plot
        height={170}
        xLabel="n"
        yLabel="x[n]"
        xDomain={[n0 - 0.5, n1 + 0.5]}
        series={[{ id: "x", label: "x[n]", style: "primary", kind: "stem", points: ns.map((n, i) => [n, xs[i]]) }]}
        ariaLabel="The sequence"
      />
      {periodic ? (
        <>
          <Plot
            height={170}
            xLabel="r"
            yLabel="|D_r|"
            xDomain={[-0.5, N0 - 0.5]}
            series={[{ id: "d", label: "|D_r|", style: "primary", kind: "stem", points: D.map((d) => [d.r, d.mag]) }]}
            ariaLabel="DTFS magnitudes"
          />
          <Plot
            height={140}
            xLabel="r"
            yLabel="∠D_r rad"
            xDomain={[-0.5, N0 - 0.5]}
            yDomain={[-PI, PI]}
            series={[{ id: "p", label: "∠D_r", style: "secondary", kind: "stem", points: D.filter((d) => d.mag > 1e-9).map((d) => [d.r, Math.atan2(d.im, d.re)]) }]}
            ariaLabel="DTFS phases"
          />
        </>
      ) : (
        <>
          <Plot
            height={180}
            xLabel="Ω (rad/sample)"
            yLabel="|X(e^jΩ)|"
            xDomain={[-2 * PI, 2 * PI]}
            bands={[{ from: -PI, to: PI, style: "primary" }]}
            markers={[{ x: cursor, label: "Ω" }]}
            series={[{ id: "m", label: "|X(e^jΩ)|", style: "primary", points: OMEGA_TICKS.map((w, i) => [w, mag[i]]) }]}
            ariaLabel="DTFT magnitude over two periods"
          />
          <Plot
            height={140}
            xLabel="Ω (rad/sample)"
            yLabel="∠X rad"
            xDomain={[-2 * PI, 2 * PI]}
            yDomain={[-PI, PI]}
            series={[{ id: "p", label: "phase (blank where |X| < 1% of its peak)", style: "secondary", points: OMEGA_TICKS.map((w, i) => [w, phase[i]]) }]}
            ariaLabel="DTFT phase"
          />
        </>
      )}
    </ViewLayout>
  );
}

/** Σ c_k z^{-k} in TeX, e.g. 1 - 0.5z^{-1}. */
function texZPoly(c) {
  const terms = [];
  c.forEach((v, k) => {
    if (Math.abs(v) < 1e-12) return;
    const mag = Math.abs(v);
    const coef = k && Math.abs(mag - 1) < 1e-12 ? "" : texNum(mag, 4);
    const pow = k === 0 ? "" : k === 1 ? "z^{-1}" : `z^{-${k}}`;
    terms.push(`${v < 0 ? "-" : terms.length ? "+" : ""} ${coef}${pow}`);
  });
  return terms.join(" ") || "0";
}

/** y[n] = Σ b_k x[n−k] − Σ_{k≥1} a_k y[n−k] in TeX. */
function texRecursion(b, a) {
  const terms = [];
  const add = (v, sym) => {
    if (Math.abs(v) < 1e-12) return;
    const mag = Math.abs(v);
    terms.push(`${v < 0 ? "-" : terms.length ? "+" : ""} ${Math.abs(mag - 1) < 1e-12 ? "" : texNum(mag, 4)}${sym}`);
  };
  b.forEach((v, k) => add(v, k ? `x[n-${k}]` : "x[n]"));
  a.slice(1).forEach((v, i) => add(-v, `y[n-${i + 1}]`));
  return `y[n] = ${terms.join(" ") || "0"}`;
}

function ZTransform({ zModel, zSource, setZSource, hz, setHz, diffEq, setDiffEq, zN, setZN, zOmega, setZOmega, exampleSelect, modeSwitch }) {
  const m = zModel && !zModel.error ? zModel : null;
  const nMax = Math.max(30, zN + 5);
  const ns = useMemo(() => Array.from({ length: nMax + 1 }, (_, n) => n), [nMax]);
  const h = useMemo(() => (m ? impulseZ(m.b, m.a, nMax + 1) : []), [m, nMax]);
  const step = useMemo(() => (m ? lfilter(m.b, m.a, ns.map(() => 1)) : []), [m, ns]);
  const Hmag = useMemo(() => (m ? Z_OMEGA.map((w) => Math.hypot(...freqZ(m.b, m.a, w))) : []), [m]);
  const zp = m ? { b: m.b, a: m.a, n_eval: zN, omega: zOmega } : null;
  const stable = m ? m.rmax < 1 - 1e-9 : false;
  const Hw = m ? Math.hypot(...freqZ(m.b, m.a, zOmega)) : NaN;
  const readouts = m
    ? [
        { id: "K", label: "Gain K", value: m.gain, reason: "H(z) = K·Π(z − zᵢ)/Π(z − pᵢ): the ratio of the leading coefficients." },
        { id: "poles", label: "Poles", value: m.poles.length, text: rootsText(m.poles), reason: "Roots of the denominator; the largest |pole| is checked with np.roots." },
        { id: "zeros", label: "Zeros", value: m.zeros.length, text: rootsText(m.zeros), reason: "Roots of the numerator." },
        {
          id: "roc",
          label: "ROC (causal)",
          value: m.rmax,
          text: m.poles.length ? (m.rmax > 0 ? `|z| > ${fmt(m.rmax)}` : "all z ≠ 0") : "whole plane",
          solver: "z_system_response",
          key: "pole_radius",
          params: zp,
          rel_tol: 1e-6,
        },
        {
          id: "stable",
          label: "Stable",
          value: stable,
          text: stable ? "yes: every pole inside |z| = 1" : "no: a pole on or outside |z| = 1",
          solver: "z_system_response",
          key: "stable",
          params: zp,
        },
        { id: "hn", label: `h[${zN}]`, value: h[zN], solver: "z_system_response", key: "h_n", params: zp, rel_tol: 1e-6 },
        { id: "Hw", label: `|H(e^jΩ)| at Ω = ${fmt(zOmega)}`, value: Hw, solver: "z_system_response", key: "H_mag", params: zp, rel_tol: 1e-6 },
        { id: "dc", label: "H(1), DC gain", value: dcGainZ(m.b, m.a), reason: "Σb / Σa: H(z) at z = 1 (Ω = 0)." },
      ]
    : [];
  const clampN = (v) => Math.max(0, Math.min(200, Math.round(v)));
  return (
    <ViewLayout
      help={HELP.discrete_z}
      formula={
        m ? (
          <>
            <Tex block tex={`H(z) = \\frac{${texZPoly(m.b)}}{${texZPoly(m.a)}} = \\sum_{n=0}^{\\infty} h[n]\\,z^{-n},\\quad \\text{ROC: } |z| > ${texNum(m.rmax, 3)}`} />
            <div className="ss-formula-row">
              <Tex tex={texRecursion(m.b, m.a)} />
              <Tex tex={`H(e^{j\\Omega}) = H(z)\\big|_{z = e^{j\\Omega}}`} />
            </div>
          </>
        ) : null
      }
      note={
        !m
          ? zModel?.error || "Type a system."
          : stable
            ? "Every pole is inside the unit circle, so the causal ROC |z| > max|pole| contains it: h[n] dies out and H(e^jΩ) exists."
            : "A pole is on or outside the unit circle: the causal h[n] does not die out, and the DTFT of h[n] does not exist."
      }
      inspector={
        <>
          {modeSwitch}
          {exampleSelect}
          <Segment
            label="System given as"
            value={zSource}
            options={[
              ["hz", "H(z)"],
              ["diff", "Difference equation"],
            ]}
            onChange={setZSource}
          />
          {zSource === "hz" ? (
            <SystemInput label="H(z)" value={hz} onChange={setHz} check={checkHz} starters={HZ_STARTERS} hint="In z or z^-1, e.g. 1/(1-0.5z^-1). Powers are whole numbers." />
          ) : (
            <SystemInput label="Difference equation" value={diffEq} onChange={setDiffEq} check={checkDiff} starters={DIFF_STARTERS} hint="In y[n−k] and x[n−k], e.g. y[n] = 0.5y[n-1] + x[n]." />
          )}
          <fieldset className="ss-group">
            <legend>Cursors</legend>
            <Slider label="Sample n" value={zN} min={0} max={30} step={1} integer lo={0} hi={200} onChange={setZN} />
            <Slider label="Frequency Ω" value={zOmega} min={0} max={PI} step={0.01} unit="rad" onChange={setZOmega} />
          </fieldset>
        </>
      }
      readouts={readouts}
    >
      {m ? (
        <>
          <div className="ss-plots-pair">
            <ZPlane poles={m.poles} zeros={m.zeros} rmax={m.rmax} />
            <Plot
              height={250}
              xLabel="Ω (rad/sample)"
              yLabel="|H(e^jΩ)|"
              xDomain={[-PI, PI]}
              markers={[{ x: zOmega, label: "Ω" }]}
              onDragX={(w) => setZOmega(Number(w.toFixed(3)))}
              series={[
                { id: "H", label: "|H(e^jΩ)|", style: "primary", points: Z_OMEGA.map((w, i) => [w, Hmag[i]]) },
                { id: "now", style: "primary", kind: "dots", points: [[zOmega, Hw]], r: 4 },
              ]}
              ariaLabel={`Magnitude of H on the unit circle from minus pi to pi; at Ω = ${fmt(zOmega)} it is ${fmt(Hw)}`}
            />
          </div>
          <Plot
            height={190}
            xLabel="n"
            yLabel="h[n]"
            xDomain={[-0.5, nMax + 0.5]}
            markers={[{ x: zN, label: "n" }]}
            onDragX={(v) => setZN(clampN(v))}
            series={[
              { id: "h", label: "impulse response h[n]", style: "primary", kind: "stem", points: ns.map((n) => [n, h[n]]) },
              { id: "s", label: "step response s[n]", style: "secondary", kind: "dots", points: ns.map((n) => [n, step[n]]) },
            ]}
            ariaLabel={`Impulse and step response; at n = ${zN}, h[n] = ${fmt(h[zN])} and s[n] = ${fmt(step[zN])}`}
          />
          <CursorReading>
            At n = {zN}: h[n] = {fmt(h[zN], 4)}, s[n] = {fmt(step[zN], 4)}. At Ω = {fmt(zOmega)} rad: |H(e^jΩ)| = {fmt(Hw, 4)}.
          </CursorReading>
        </>
      ) : null}
    </ViewLayout>
  );
}

function DftView({ dft, expr, setExpr, dftL, setDftL, dftN, setDftN, exampleSelect, modeSwitch }) {
  const [k, setK] = useState(null); // the bin a student points at; null follows the strongest
  const L = dftL;
  const N = dftN;
  const dtftCurve = useMemo(() => {
    if (!dft) return [];
    const ns = Array.from({ length: L }, (_, n) => n);
    return linspace(0, 2 * PI, 801).map((w) => [w, Math.hypot(...dtft(ns, dft.xs, w))]);
  }, [dft, L]);
  if (!dft) return null;
  const kCur = Math.min(N - 1, k ?? dft.k);
  const samples = dft.xs;
  const bp = { samples, n_fft: N, k: dft.k };
  const parseval = dft.mags.reduce((s, v) => s + v * v, 0) / N;
  const energy = samples.reduce((s, v) => s + v * v, 0);
  const readouts = [
    { id: "N", label: "DFT length N", value: N, reason: `${L} samples and ${N - L} zeros of padding.` },
    { id: "dw", label: "Bin spacing 2π/N", value: (2 * PI) / N, unit: "rad", reason: "X[k] samples the DTFT at Ω = 2πk/N." },
    { id: "k", label: "Strongest non-DC bin k", value: dft.k, solver: "dft_spectrum", key: "dominant_index", params: { samples: dft.padded, fs_hz: N } },
    { id: "xk", label: `|X[${dft.k}]|`, value: dft.mags[dft.k], solver: "dft_bin", params: bp, rel_tol: 1e-6 },
    { id: "pk", label: "(1/N)Σ|X[k]|²", value: parseval, solver: "dft_bin", key: "parseval", params: bp, rel_tol: 1e-6 },
    { id: "e", label: "Energy Σ|x[n]|²", value: energy, reason: "Parseval: equals (1/N)Σ|X[k]|², padding or not." },
  ];
  const wk = (2 * PI * kCur) / N;
  return (
    <ViewLayout
      help={HELP.discrete_dft}
      formula={
        <>
          <Tex block tex={`X[k] = \\sum_{n=0}^{N-1} x[n]\\,e^{-j 2\\pi k n / N} = X(e^{j\\Omega})\\big|_{\\Omega = 2\\pi k/N},\\quad N = ${N},\\ L = ${L}`} />
          <div className="ss-formula-row">
            <Tex tex={`x[n] = \\texttt{${texText(expr)}},\\ 0 \\le n < ${L}${N > L ? `,\\ \\text{then } ${N - L}\\ \\text{zeros}` : ""}`} />
          </div>
        </>
      }
      note={
        N > L
          ? "Zero-padding adds bins, not information: the DFT just samples the same DTFT (the curve) more finely."
          : "With N = L each bin is 2π/L apart. Raise N to pad with zeros and see the DTFT between the bins."
      }
      inspector={
        <>
          {modeSwitch}
          {exampleSelect}
          <ExprInput label="Sequence x[n]" variable="n" value={expr} onChange={setExpr} starters={STARTERS} />
          <Slider label="Samples L" value={L} min={1} max={64} step={1} integer lo={1} hi={400} onChange={(v) => {
              setDftL(v);
              if (N < v) setDftN(v);
            }} />
          <Slider label="DFT length N" value={N} min={L} max={Math.max(256, L)} step={1} integer lo={L} hi={4096} onChange={setDftN} />
          <div className="ss-row">
            <button type="button" className="ss-button" onClick={() => setDftN(L)}>N = L (no padding)</button>
            <button type="button" className="ss-button" onClick={() => setDftN(Math.min(4096, 2 ** Math.ceil(Math.log2(Math.max(2, 4 * L)))))}>Pad to a power of 2</button>
          </div>
          <Slider label="Bin cursor k" value={kCur} min={0} max={N - 1} step={1} integer lo={0} hi={N - 1} onChange={setK} />
        </>
      }
      readouts={readouts}
    >
      <Plot
        height={170}
        xLabel="n"
        yLabel="x[n]"
        xDomain={[-0.5, N - 0.5]}
        series={[
          { id: "x", label: "x[n]", style: "primary", kind: "stem", points: samples.map((v, n) => [n, v]) },
          ...(N > L ? [{ id: "pad", label: "zero padding", style: "muted", kind: "dots", points: Array.from({ length: N - L }, (_, i) => [L + i, 0]), r: 2.5 }] : []),
        ]}
        ariaLabel={`The ${L} samples and ${N - L} padded zeros`}
      />
      <Plot
        height={220}
        xLabel="Ω (rad/sample)"
        yLabel="|X|"
        xDomain={[0, 2 * PI]}
        markers={[{ x: wk, label: `k = ${kCur}` }]}
        onDragX={(w) => setK(Math.max(0, Math.min(N - 1, Math.round((w * N) / (2 * PI)))))}
        series={[
          { id: "dtft", label: "|X(e^jΩ)| (DTFT)", style: "muted", points: dtftCurve },
          { id: "dft", label: `|X[k]| (DFT, N = ${N})`, style: "primary", kind: "stem", points: dft.mags.map((v, i) => [(2 * PI * i) / N, v]) },
        ]}
        ariaLabel={`DFT magnitudes at Ω = 2πk/${N} with the DTFT curve; bin ${kCur} has |X| = ${fmt(dft.mags[kCur])}`}
      />
      <CursorReading>
        Bin k = {kCur}: Ω = {fmt(wk, 4)} rad, |X[k]| = {fmt(dft.mags[kCur], 4)}, and the DTFT there is the same value.
      </CursorReading>
    </ViewLayout>
  );
}
