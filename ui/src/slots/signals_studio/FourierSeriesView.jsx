import { useMemo, useState } from "react";
import { useShared } from "./shared.jsx";
import { SHAPES, makeSignal, linspace } from "../../studio-engine/signals/library.js";
import { seriesCoeffs, partialSum } from "../../studio-engine/signals/fourier.js";
import { Plot, fmt } from "./Plot.jsx";
import { Select, Slider, Tex, Toggle, ViewLayout, texNum, useAnimate, wrap } from "./parts.jsx";

// The five waveforms solvers.signals.fourier_series_std also knows, so a0 and c1 can be checked.
const WAVES = ["square", "triangle", "sawtooth", "half_rect_sine", "full_rect_sine"];

const COEFF_TEX = {
  square: "b_n = \\frac{4A}{n\\pi}\\ (n\\ \\text{odd}),\\quad a_n = 0",
  triangle: "b_n = \\frac{8A}{n^2\\pi^2}(-1)^{(n-1)/2}\\ (n\\ \\text{odd}),\\quad a_n = 0",
  sawtooth: "b_n = \\frac{2A}{n\\pi}(-1)^{n+1},\\quad a_n = 0",
  half_rect_sine: "a_0 = \\frac{A}{\\pi},\\ b_1 = \\frac{A}{2},\\ a_n = \\frac{-2A}{\\pi(n^2-1)}\\ (n\\ \\text{even})",
  full_rect_sine: "a_0 = \\frac{2A}{\\pi},\\ a_n = \\frac{-4A}{\\pi(n^2-1)}\\ (n\\ \\text{even})",
};

export function FourierSeriesView() {
  const [wave, setWave] = useShared("wave", "square");
  const [amp, setAmp] = useShared("amp", 1);
  const [T, setT] = useShared("T", 1);
  const [N, setN] = useShared("N", 5);
  const [showPhase, setShowPhase] = useShared("show_phase", false);
  // Start: the wave travels right at half a period per second; delay is how far it has moved.
  const [delay, setDelay] = useState(0);
  useAnimate((dt) => setDelay((d) => wrap(d + (dt * T) / 2, 0, T)));

  const x = useMemo(() => makeSignal(wave, { amp, width: T }), [wave, amp, T]);
  const c = useMemo(() => seriesCoeffs(x, T, N), [x, T, N]);
  const ts = useMemo(() => linspace(-T, T, 801), [T]);
  const approx = useMemo(() => ts.map((t) => partialSum(c, t - delay)), [ts, c, delay]);
  const target = ts.map((t) => x(t - delay));

  const lines = c.harmonics.filter((h) => h.amp > 1e-9);
  const spectrum = [
    ...(Math.abs(c.a0) > 1e-9 ? [[0, Math.abs(c.a0)]] : []),
    ...lines.map((h) => [h.n * c.f0, h.amp]),
  ];
  const meanSq = target.reduce((s, v) => s + v * v, 0) / target.length;
  const kept = c.a0 ** 2 + c.harmonics.reduce((s, h) => s + h.amp ** 2 / 2, 0);
  const peak = Math.max(...approx);
  const c1 = c.harmonics[0]?.amp ?? 0;
  const solver = { waveform: wave, amplitude: amp, f0_hz: c.f0, n_harmonics: N };

  return (
    <ViewLayout
      formula={
        <>
          <Tex block tex={`x(t) \\approx a_0 + \\sum_{n=1}^{${N}} \\big(a_n\\cos n\\omega_0 t + b_n \\sin n\\omega_0 t\\big),\\qquad \\omega_0 = \\frac{2\\pi}{T} = ${texNum(2 * Math.PI * c.f0)}\\ \\text{rad/s}`} />
          <div className="ss-formula-row">
            <Tex tex={COEFF_TEX[wave]} />
          </div>
        </>
      }
      note={
        wave === "square" || wave === "sawtooth"
          ? "Raise N: the ripple squeezes toward the jump but its peak stays about 9% of the jump above it (Gibbs phenomenon)."
          : "Smooth waveforms converge fast: their coefficients fall like 1/n² or faster."
      }
      inspector={
        <>
          <Select label="Waveform" value={wave} options={WAVES.map((id) => [id, SHAPES[id].label])} onChange={setWave} />
          <Slider label="Harmonics N" value={N} min={1} max={99} step={1} integer lo={1} hi={300} onChange={setN} />
          <Slider label="Amplitude A" value={amp} min={0.1} max={3} step={0.1} onChange={setAmp} />
          <Slider label="Period T" value={T} min={0.1} max={4} step={0.05} unit="s" positive onChange={setT} />
          <Toggle label="Show phase spectrum" checked={showPhase} onChange={setShowPhase} />
          {delay ? (
            <p className="ss-hint">
              Delayed by {fmt(delay)} s: the amplitude spectrum doesn&apos;t move, and each phase φₙ turns by −nω₀·delay.
            </p>
          ) : null}
        </>
      }
      readouts={[
        { id: "a0", label: "a₀ (DC)", value: c.a0, solver: "fourier_series_std", key: "a0", params: solver },
        { id: "c1", label: "|c₁| fundamental", value: c1, solver: "fourier_series_std", params: solver },
        { id: "peak", label: "Peak of partial sum", value: peak, reason: "Read from the plotted partial sum." },
        { id: "power", label: "Power kept", value: (100 * kept) / meanSq, unit: "%", reason: "Parseval: (a₀² + Σ(aₙ²+bₙ²)/2) / mean x²." },
      ]}
    >
      <Plot
        xLabel="t (s)"
        series={[
          { id: "x", label: "x(t)", style: "muted", points: ts.map((t, i) => [t, target[i]]) },
          { id: "s", label: `partial sum, N = ${N}`, style: "primary", points: ts.map((t, i) => [t, approx[i]]) },
        ]}
        ariaLabel="Waveform and its partial sum"
      />
      <Plot
        height={160}
        xLabel="f (Hz)"
        yLabel="|cₙ|"
        xDomain={[-0.5 * c.f0, (N + 0.5) * c.f0]}
        series={[{ id: "amp", label: "amplitude per harmonic", style: "primary", kind: "stem", points: spectrum }]}
        ariaLabel="Amplitude spectrum"
      />
      {showPhase ? (
        <Plot
          height={150}
          xLabel="f (Hz)"
          yLabel="phase (rad)"
          yDomain={[-Math.PI, Math.PI]}
          xDomain={[-0.5 * c.f0, (N + 0.5) * c.f0]}
          series={[{ id: "ph", label: "phase φₙ", style: "secondary", kind: "stem", points: lines.map((h) => [h.n * c.f0, wrap(h.phase - 2 * Math.PI * h.n * c.f0 * delay, -Math.PI, Math.PI)]) }]}
          ariaLabel="Phase spectrum"
        />
      ) : null}
    </ViewLayout>
  );
}
