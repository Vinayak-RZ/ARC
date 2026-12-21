import { useMemo, useState } from "react";
import { useShared } from "./shared.jsx";
import { linspace } from "../../studio-engine/signals/library.js";
import { exprFn } from "../../studio-engine/signals/expr.js";
import { trapz } from "../../studio-engine/signals/convolve.js";
import { dtft, dtfs, discretePeriod } from "../../studio-engine/signals/discrete.js";
import { Plot, fmt } from "./Plot.jsx";
import { ExprInput, Select, Slider, Tex, Toggle, ViewLayout, texNum, texText, useAnimate, wrap } from "./parts.jsx";
import { HELP } from "./help.js";

const PI = Math.PI;
const STARTERS = ["0.8^n*u(n)", "u(n+2)-u(n-3)", "cos(pi*n/4)", "delta(n)", "(-0.5)^n*u(n)", "n*0.9^n*u(n)"];

// Worked examples; the MCP tool signals_studio_load_example offers the same ones.
const EXAMPLES = {
  exp_0_8: { label: "0.8ⁿ u[n]", set: { expr: "0.8^n*u(n)", periodic: false, n0: -5, n1: 30 } },
  pulse_5: { label: "5-sample pulse u[n+2] − u[n−3]", set: { expr: "u(n+2)-u(n-3)", periodic: false, n0: -10, n1: 10 } },
  cos_pi_4: { label: "cos(πn/4), period 8", set: { expr: "cos(pi*n/4)", periodic: true, N0: 8, omega0: PI / 4 } },
  cos_1: { label: "cos(n): not periodic", set: { expr: "cos(n)", periodic: false, n0: 0, n1: 40, omega0: 1 } },
};

const OMEGA_TICKS = linspace(-2 * PI, 2 * PI, 1201);

export function DiscreteView() {
  const [expr, setExpr] = useShared("expr", "0.8^n*u(n)");
  const [n0, setN0] = useShared("n0", -5);
  const [n1, setN1] = useShared("n1", 30);
  const [periodic, setPeriodic] = useShared("periodic", false);
  const [N0, setN0p] = useShared("N0", 8);
  const [omega0, setOmega0] = useShared("omega0", PI / 4);
  const setters = { expr: setExpr, n0: setN0, n1: setN1, periodic: setPeriodic, N0: setN0p, omega0: setOmega0 };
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

  const X = useMemo(() => (periodic ? null : OMEGA_TICKS.map((w) => dtft(ns, xs, w))), [periodic, ns, xs]);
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
