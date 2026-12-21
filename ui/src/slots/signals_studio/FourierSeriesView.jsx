import { useMemo, useState } from "react";
import { useShared } from "./shared.jsx";
import { SHAPES, makePeriodic, linspace, periodicImpulses, impulseArrows } from "../../studio-engine/signals/library.js";
import { seriesCoeffs, partialSum, symmetry, filterSeries, firstOrder, addSeriesImpulses } from "../../studio-engine/signals/fourier.js";
import { Plot, fmt } from "./Plot.jsx";
import { CursorReadout, ExprInput, FreqSlider, ParamSliders, Select, Slider, Tex, Toggle, ViewLayout, texNum, texText, useAnimate, useFreq, wrap } from "./parts.jsx";
import { HELP } from "./help.js";

// solvers.signals.fourier_series_std knows these five, so a0 and c1 can be checked for them.
const SOLVER_WAVES = ["square", "triangle", "sawtooth", "half_rect_sine", "full_rect_sine"];
const WAVES = [...SOLVER_WAVES.map((id) => [id, SHAPES[id].label]), ["pulse_train", "Pulse train (duty d)"], ["custom", "Type your own (one period)…"]];

const COEFF_TEX = {
  square: "b_n = \\frac{4A}{n\\pi}\\ (n\\ \\text{odd}),\\quad a_n = 0",
  triangle: "b_n = \\frac{8A}{n^2\\pi^2}(-1)^{(n-1)/2}\\ (n\\ \\text{odd}),\\quad a_n = 0",
  sawtooth: "b_n = \\frac{2A}{n\\pi}(-1)^{n+1},\\quad a_n = 0",
  half_rect_sine: "a_0 = \\frac{A}{\\pi},\\ b_1 = \\frac{A}{2},\\ a_n = \\frac{-2A}{\\pi(n^2-1)}\\ (n\\ \\text{even})",
  full_rect_sine: "a_0 = \\frac{2A}{\\pi},\\ a_n = \\frac{-4A}{\\pi(n^2-1)}\\ (n\\ \\text{even})",
  pulse_train: "a_0 = Ad,\\quad a_n = \\frac{2A}{n\\pi}\\sin(n\\pi d),\\quad b_n = 0",
};

// Worked examples; the MCP tool signals_studio_load_example offers the same ones.
const EXAMPLES = {
  exp_half_period_pi: { label: "e^(−t/2) over 0 ≤ t < π, repeated", set: { wave: "custom", expr: "exp(-t/2)", T: Math.PI, amp: 1, system: "none" } },
  pulse_duty_quarter: { label: "Pulse train, duty ¼", set: { wave: "pulse_train", duty: 0.25, T: 1, amp: 1 } },
  square_through_rc: { label: "Square wave through a low-pass RC, f_c = 2 Hz", set: { wave: "square", T: 1, amp: 1, system: "lowpass", cutoff: 2 } },
  impulse_train: { label: "Impulse train δ(t) every T = 1 s: a₀ = 1/T, every aₙ = 2/T", set: { wave: "custom", expr: "delta(t)", vars: {}, T: 1, amp: 1, system: "none" } },
  sawtooth_param: { label: "Typed ramp k·t over 0 ≤ t < 2 with k = 0.5", set: { wave: "custom", expr: "k*t", vars: { k: 0.5 }, T: 2, amp: 1, system: "none" } },
};

const PERIOD_STARTERS = ["exp(-t/2)", "t", "1-t", "sin(pi*t)^2", "rect(t-0.5)"];

export function FourierSeriesView() {
  const [wave, setWave] = useShared("wave", "square");
  const [amp, setAmp] = useShared("amp", 1);
  const [T, setT] = useShared("T", 1);
  const [N, setN] = useShared("N", 5);
  const [showPhase, setShowPhase] = useShared("show_phase", false);
  const [duty, setDuty] = useShared("duty", 0.5);
  const [expr, setExpr] = useShared("expr", "exp(-t/2)");
  const [vars, setVars] = useShared("vars", {});
  const [system, setSystem] = useShared("system", "none");
  const [cutoff, setCutoff] = useShared("cutoff", 2);
  const [showError, setShowError] = useShared("show_error", false);
  const [showPower, setShowPower] = useShared("show_power", false);
  const setters = { wave: setWave, amp: setAmp, T: setT, N: setN, duty: setDuty, expr: setExpr, vars: setVars, system: setSystem, cutoff: setCutoff };
  const { k, axis } = useFreq();
  // Start: the wave travels right at half a period per second; delay is how far it has moved.
  const [delay, setDelay] = useState(0);
  useAnimate((dt) => setDelay((d) => wrap(d + (dt * T) / 2, 0, T)));

  const x = useMemo(() => makePeriodic(wave, { amp, T, duty, expr, vars }), [wave, amp, T, duty, expr, vars]);
  // delta(t − t₀) in a typed period: an impulse train, added to the coefficients exactly.
  const imps = useMemo(() => (wave === "custom" ? periodicImpulses(expr, { amp, T, vars }) : []), [wave, expr, amp, T, vars]);
  // Typed waves can have jumps anywhere, so give them a fine grid; library waves are exact on the default one.
  const c = useMemo(
    () => addSeriesImpulses(seriesCoeffs(x, T, N, wave === "custom" ? Math.max(8192, 64 * N) : undefined), imps, T),
    [x, T, N, wave, imps],
  );
  const sym = useMemo(() => symmetry(x, T), [x, T]);
  const out = useMemo(() => filterSeries(c, system, cutoff), [c, system, cutoff]);
  const ts = useMemo(() => linspace(-T, T, 801), [T]);
  const approx = useMemo(() => ts.map((t) => partialSum(c, t - delay)), [ts, c, delay]);
  const filtered = useMemo(() => (system === "none" ? null : ts.map((t) => partialSum(out, t - delay))), [ts, out, delay, system]);
  const target = ts.map((t) => x(t - delay));

  const lines = c.harmonics.filter((h) => h.amp > 1e-9);
  const spectrum = [...(Math.abs(c.a0) > 1e-9 ? [[0, Math.abs(c.a0)]] : []), ...lines.map((h) => [h.n * c.f0 * k, h.amp])];
  const outSpectrum = [...(Math.abs(out.a0) > 1e-9 ? [[0, Math.abs(out.a0)]] : []), ...out.harmonics.filter((h) => h.amp > 1e-9).map((h) => [h.n * c.f0 * k, h.amp])];
  const meanSq = target.reduce((s, v) => s + v * v, 0) / target.length;
  const kept = c.a0 ** 2 + c.harmonics.reduce((s, h) => s + h.amp ** 2 / 2, 0);
  const peak = Math.max(...approx);
  const c1 = c.harmonics[0]?.amp ?? 0;
  const checkable = SOLVER_WAVES.includes(wave);
  const solver = { waveform: wave, amplitude: amp, f0_hz: c.f0, n_harmonics: N };
  const numeric = { waveform: wave, amplitude: amp, period_s: T, duty, expr: expr || "", ...(Object.keys(vars || {}).length ? { vars } : {}) };
  // Each impulse repeats every period: draw the copies inside the window, moved by the delay.
  const shownImps = imps.flatMap(({ t, w }) => [-1, 0, 1].map((k) => ({ t: t + k * T + delay, w }))).filter(({ t }) => t >= -T && t <= T);
  const arrowSpan = { lo: -T, hi: T, xSpan: 2 * T, ySpan: Math.max(1, ...imps.map((p) => Math.abs(p.w))) };
  // Cursors: a time t on the waveform plot and a harmonic n on the spectrum, each with a keyboard slider.
  const [tCur, setTCur] = useState(0.25);
  const tc = Math.min(T, Math.max(-T, tCur));
  const [nCur, setNCur] = useState(1);
  const nc = Math.min(N, Math.max(0, Math.round(nCur)));
  const hc = nc === 0 ? { amp: Math.abs(c.a0), phase: c.a0 < 0 ? Math.PI : 0 } : c.harmonics[nc - 1];
  const sumAt = partialSum(c, tc - delay);
  const largest = c.harmonics.reduce((best, h) => (h.amp > best.amp ? h : best), { n: 0, amp: Math.abs(c.a0) });
  const powerShare = [...(c.a0 ? [[0, (100 * c.a0 ** 2) / meanSq]] : []), ...lines.map((h) => [h.n * c.f0 * k, (100 * h.amp ** 2) / 2 / meanSq])];

  const symText = [
    sym.even ? "Even: x(−t) = x(t), so every bₙ = 0" : null,
    sym.odd ? "Odd: x(−t) = −x(t), so a₀ and every aₙ = 0" : null,
    sym.halfWave ? "Half-wave: x(t + T/2) = −x(t), so even harmonics vanish" : null,
  ].filter(Boolean);
  const H1 = firstOrder(system, cutoff, c.f0);

  const coeffTex =
    wave === "custom"
      ? `x(t) = ${amp === 1 ? "" : `${texNum(amp)}\\,`}g(t \\bmod T),\\quad g(t) = \\texttt{${texText(expr)}},\\ 0 \\le t < T = ${texNum(T)}`
      : COEFF_TEX[wave];

  return (
    <ViewLayout
      help={HELP.series}
      formula={
        <>
          <Tex block tex={`x(t) \\approx a_0 + \\sum_{n=1}^{${N}} \\big(a_n\\cos n\\omega_0 t + b_n \\sin n\\omega_0 t\\big),\\qquad \\omega_0 = \\frac{2\\pi}{T} = ${texNum(2 * Math.PI * c.f0)}\\ \\text{rad/s}`} />
          <div className="ss-formula-row">
            <Tex tex={coeffTex} />
            {system !== "none" ? <Tex tex={`H(j\\omega) = ${system === "lowpass" ? "\\frac{1}{1 + j\\omega/\\omega_c}" : "\\frac{j\\omega/\\omega_c}{1 + j\\omega/\\omega_c}"},\\ \\ y(t) = \\sum |H(jn\\omega_0)|\\,c_n \\cos(n\\omega_0 t + \\phi_n + \\angle H)`} /> : null}
          </div>
        </>
      }
      note={
        wave === "square" || wave === "sawtooth" || wave === "pulse_train" || wave === "custom"
          ? "Raise N: near a jump the ripple squeezes in, but its peak stays about 9% of the jump (Gibbs phenomenon). Turn on the error plot to see it."
          : "Smooth waveforms converge fast: their coefficients fall like 1/n² or faster."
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
          <Select label="Waveform" value={wave} options={WAVES} onChange={setWave} />
          {wave === "pulse_train" ? <Slider label="Duty cycle d" value={duty} min={0.05} max={0.95} step={0.01} positive hi={0.999} onChange={setDuty} /> : null}
          {wave === "custom" ? (
            <>
              <ExprInput
                label="One period g(t), 0 ≤ t < T"
                value={expr}
                vars={vars || {}}
                impulses
                onChange={(e, v) => {
                  setExpr(e);
                  setVars(v);
                }}
                starters={PERIOD_STARTERS}
              />
              <ParamSliders vars={vars || {}} onChange={setVars} />
            </>
          ) : null}
          <Slider label="Harmonics N" value={N} min={1} max={99} step={1} integer lo={1} hi={300} onChange={setN} />
          <Slider label="Amplitude A" value={amp} min={0.1} max={3} step={0.1} onChange={setAmp} />
          <Slider label="Period T" value={T} min={0.1} max={4} step={0.05} unit="s" positive onChange={setT} />
          {symText.length ? (
            <div className="ss-symmetry" aria-label="Symmetry">
              {symText.map((t) => (
                <span key={t} className="ss-chip is-verified" title="Found by comparing x(t) with x(−t) and x(t + T/2) over a period">
                  {t}
                </span>
              ))}
            </div>
          ) : (
            <p className="ss-hint">No even, odd or half-wave symmetry, so expect both aₙ and bₙ.</p>
          )}
          <fieldset className="ss-group">
            <legend>Through a system</legend>
            <Select
              label="Pass through"
              value={system}
              options={[
                ["none", "Nothing (just the series)"],
                ["lowpass", "Low-pass RC filter"],
                ["highpass", "High-pass RC filter"],
              ]}
              onChange={setSystem}
            />
            {system !== "none" ? <FreqSlider label="Cutoff f_c" value={cutoff} min={0.2} max={20} positive onChange={setCutoff} /> : null}
            {system !== "none" ? (
              <p className="ss-hint">
                Each harmonic is scaled by |H(jnω₀)| and shifted by ∠H. A low-pass rounds the corners (high harmonics shrink); a high-pass keeps the edges and removes the
                average.
              </p>
            ) : null}
          </fieldset>
          <Toggle label="Show phase spectrum" checked={showPhase} onChange={setShowPhase} />
          <Toggle label="Show error x(t) − partial sum" checked={showError} onChange={setShowError} />
          <Toggle label="Show power per harmonic (Parseval)" checked={showPower} onChange={setShowPower} />
          {delay ? (
            <p className="ss-hint">
              Delayed by {fmt(delay)} s: the amplitude spectrum doesn&apos;t move, and each phase φₙ turns by −nω₀·delay.
            </p>
          ) : null}
        </>
      }
      readouts={[
        checkable
          ? { id: "a0", label: "a₀ (DC)", value: c.a0, solver: "fourier_series_std", key: "a0", params: solver }
          : { id: "a0", label: "a₀ (DC)", value: c.a0, solver: "fourier_series_numeric", key: "a0", params: numeric },
        checkable
          ? { id: "c1", label: "|c₁| fundamental", value: c1, solver: "fourier_series_std", params: solver }
          : { id: "c1", label: "|c₁| fundamental", value: c1, solver: "fourier_series_numeric", params: numeric },
        { id: "peak", label: "Peak of partial sum", value: peak, reason: "Read from the plotted partial sum." },
        imps.length
          ? { id: "power", label: "Power kept", value: NaN, text: "—", unit: "%", reason: "An impulse has infinite power, so no share of it can be kept." }
          : { id: "power", label: "Power kept", value: (100 * kept) / meanSq, unit: "%", reason: "Parseval: (a₀² + Σ(aₙ²+bₙ²)/2) / mean x²." },
        ...(system !== "none"
          ? [{ id: "h1", label: "|H| at the fundamental", value: Math.hypot(...H1), reason: "First-order RC: 1/√(1 + (f/f_c)²) for low-pass." }]
          : []),
      ]}
    >
      <Plot
        xLabel="t (s)"
        series={[
          { id: "s", label: `partial sum, N = ${N}`, style: "primary", points: ts.map((t, i) => [t, approx[i]]) },
          ...(filtered ? [{ id: "y", label: `output y(t) after ${system === "lowpass" ? "low" : "high"}-pass`, style: "secondary", points: ts.map((t, i) => [t, filtered[i]]) }] : []),
          // The target goes last, dashed, so it stays visible on top of a converged sum.
          { id: "x", label: "x(t)", style: "muted", points: ts.map((t, i) => [t, target[i]]) },
          ...(imps.length ? [{ id: "xi", label: "δ in x (area)", style: "secondary", width: 2, points: impulseArrows(shownImps, arrowSpan) }] : []),
        ]}
        markers={[{ x: tc, label: "t" }]}
        onDragX={setTCur}
        ariaLabel={`Waveform x(t) and its partial sum with ${N} harmonics over two periods; at t = ${fmt(tc)} s the partial sum is ${fmt(sumAt)}`}
      />
      {showError ? (
        <Plot
          height={140}
          xLabel="t (s)"
          yLabel="x − partial sum"
          series={[{ id: "err", label: "error", style: "down", points: ts.map((t, i) => [t, target[i] - approx[i]]) }]}
          ariaLabel="Error of the partial sum"
        />
      ) : null}
      <Plot
        height={160}
        xLabel={axis}
        yLabel="|cₙ|"
        xDomain={[-0.5 * c.f0 * k, (N + 0.5) * c.f0 * k]}
        markers={[{ x: nc * c.f0 * k, label: `n = ${nc}` }]}
        onDragX={(v) => setNCur(Math.round(v / (c.f0 * k)))}
        series={[
          { id: "amp", label: "amplitude per harmonic", style: "primary", kind: "stem", points: spectrum },
          ...(system !== "none" ? [{ id: "out", label: "after the filter", style: "secondary", kind: "dots", points: outSpectrum }] : []),
        ]}
        ariaLabel={`Line spectrum |cₙ| for n = 0 to ${N}; the largest line is n = ${largest.n} at ${fmt(largest.amp)}`}
      />
      <div className="ss-cursors">
        <CursorReadout
          label="Cursor t"
          value={tc}
          min={-T}
          max={T}
          step={T / 200}
          unit="s"
          onChange={setTCur}
          readings={[
            { label: "x(t)", value: x(tc - delay) },
            { label: `partial sum (N = ${N})`, value: sumAt },
            ...(system !== "none" ? [{ label: "y(t)", value: partialSum(out, tc - delay) }] : []),
          ]}
        />
        <CursorReadout
          label="Harmonic n"
          value={nc}
          min={0}
          max={N}
          step={1}
          onChange={(v) => setNCur(Math.round(v))}
          readings={[
            { label: freqLabel(axis), value: nc * c.f0 * k },
            { label: `|c${nc}|`, value: hc?.amp ?? 0 },
            { label: `φ${nc}`, value: hc?.phase ?? 0, unit: "rad" },
          ]}
        />
      </div>
      {showPower ? (
        <Plot
          height={150}
          xLabel={axis}
          yLabel="% of power"
          xDomain={[-0.5 * c.f0 * k, (N + 0.5) * c.f0 * k]}
          series={[{ id: "pw", label: "power in each harmonic", style: "positive", kind: "stem", points: powerShare }]}
          ariaLabel="Power per harmonic"
        />
      ) : null}
      {showPhase ? (
        <Plot
          height={150}
          xLabel={axis}
          yLabel="phase (rad)"
          yDomain={[-Math.PI, Math.PI]}
          xDomain={[-0.5 * c.f0 * k, (N + 0.5) * c.f0 * k]}
          series={[{ id: "ph", label: "phase φₙ", style: "secondary", kind: "stem", points: lines.map((h) => [h.n * c.f0 * k, wrap(h.phase - 2 * Math.PI * h.n * c.f0 * delay, -Math.PI, Math.PI)]) }]}
          ariaLabel="Phase spectrum"
        />
      ) : null}
    </ViewLayout>
  );
}

/** "f (Hz)" → "f", "ω (rad/s)" → "ω". */
function freqLabel(axis) {
  return axis.split(" ")[0];
}
