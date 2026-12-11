import { useMemo, useRef, useState } from "react";
import { useShared } from "./shared.jsx";
import { makeSignal, transformOf, linspace, support } from "../../studio-engine/signals/library.js";
import { trapz } from "../../studio-engine/signals/convolve.js";
import { dftMagnitude } from "../../studio-engine/signals/fourier.js";
import { Plot, fmt } from "./Plot.jsx";
import { Select, SignalPicker, Slider, Tex, Toggle, ViewLayout, signalTex, texNum, useAnimate } from "./parts.jsx";

const SHAPES_WITH_FT = ["rect", "tri", "gaussian", "exp", "sinc"];
const PAIR_TEX = {
  rect: "\\mathrm{rect}(t) \\;\\Longleftrightarrow\\; \\mathrm{sinc}(f)",
  tri: "\\Lambda(t) \\;\\Longleftrightarrow\\; \\mathrm{sinc}^2(f)",
  gaussian: "e^{-\\pi t^2} \\;\\Longleftrightarrow\\; e^{-\\pi f^2}",
  exp: "e^{-t}u(t) \\;\\Longleftrightarrow\\; \\frac{1}{1 + j2\\pi f}",
  sinc: "\\mathrm{sinc}(t) \\;\\Longleftrightarrow\\; \\mathrm{rect}(f)",
};

// Worked examples from the course modules, in the studio's terms (a = 1/w, f_c = ω/2π).
const EXAMPLES = {
  m3rect: { label: "rect(t/τ) with τ = 2", sig: { shape: "rect", width: 2 }, modulate: false },
  m3exp: { label: "e^(−at)u(t) with a = 2", sig: { shape: "exp", width: 0.5 }, modulate: false },
  m4mod: { label: "rect(t/4)·cos 10t", sig: { shape: "rect", width: 4 }, modulate: true, fc: 10 / (2 * Math.PI) },
};

/** Round up to 1, 2 or 5 × 10ᵏ, so the window doesn't twitch while the shift animates. */
function niceUp(v) {
  const e = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 5, 10].map((m) => m * e).find((c) => c >= v);
}
// DFT check: 1024 samples at 64 Hz over [−8, 8) s.
const FS = 64;
const SAMPLE_T = Array.from({ length: 1024 }, (_, n) => -8 + n / FS);

const SIGNAL_INIT = { shape: "rect", amp: 1, width: 1, shift: 0, reverse: false };

export function FourierTransformView() {
  const [sig, setSig] = useShared("signal", SIGNAL_INIT);
  const [modulate, setModulate] = useShared("modulate", false);
  const [fc, setFc] = useShared("fc", 3);
  // Start: swing the shift t₀ between −2 s and +2 s every 8 s. |X(f)| holds still; the phase slope tilts.
  const swing = useRef(0);
  useAnimate((dt) => {
    swing.current += dt;
    const shift = Math.round(200 * Math.sin((2 * Math.PI * swing.current) / 8)) / 100;
    setSig((v) => (v.shift === shift ? v : { ...v, shift }));
  });

  const base = useMemo(() => makeSignal(sig.shape, sig), [sig]);
  const S = useMemo(() => transformOf(sig.shape, sig), [sig]);
  const x = useMemo(() => (modulate ? (t) => base(t) * Math.cos(2 * Math.PI * fc * t) : base), [base, modulate, fc]);
  const X = useMemo(() => {
    if (!modulate) return S;
    return (f) => {
      const [a, b] = S(f - fc);
      const [c, d] = S(f + fc);
      return [(a + c) / 2, (b + d) / 2];
    };
  }, [S, modulate, fc]);

  // Windows follow the signal, so any width, shift or carrier a student types stays in view.
  const [sa, sb] = support(sig.shape, sig);
  const half = niceUp(Math.max(Math.abs(sa), Math.abs(sb), 0.5 * sig.width) * 1.15);
  const dtWant = Math.min(sig.width / 100, modulate ? 1 / (20 * Math.abs(fc)) : Infinity);
  const nT = Math.round(Math.min(20001, Math.max(1201, (2 * half) / dtWant + 1)));
  const TS = useMemo(() => linspace(-half, half, nT), [half, nT]);
  const fMax = niceUp(4 / sig.width + (modulate ? Math.abs(fc) : 0));
  const nF = Math.round(Math.min(20001, Math.max(1201, 20 * fMax * sig.width)));
  const fs = useMemo(() => linspace(-fMax, fMax, nF), [fMax, nF]);
  const spec = useMemo(() => fs.map(X), [fs, X]);
  const mags = spec.map(([re, im]) => Math.hypot(re, im));
  const peakMag = Math.max(...mags);
  const phase = spec.map(([re, im], i) => (mags[i] > 1e-3 * peakMag ? Math.atan2(im, re) : NaN));
  const xt = TS.map(x);

  const energyT = trapz(TS, xt.map((v) => v * v));
  const energyF = trapz(fs, mags.map((m) => m * m));
  const samples = useMemo(() => SAMPLE_T.map(x), [x]);
  const dft = useMemo(() => dftMagnitude(samples, FS), [samples]);

  const notes = [];
  if (sig.shift) notes.push(`Shift t₀ = ${fmt(sig.shift)} s multiplies X(f) by e^(−j2πf·t₀): the phase gains a slope of ${fmt(-2 * Math.PI * sig.shift)} rad/Hz, and |X(f)| does not change.`);
  if (sig.width !== 1) notes.push(`Width w = ${fmt(sig.width)} s: wider in time is narrower in frequency, and the height scales by w.`);
  if (sig.reverse) notes.push("Reversal x(−t) gives X(−f): for a real signal, the phase flips sign.");
  if (modulate) notes.push(`Multiplying by cos(2π·${fmt(fc)}t) splits the spectrum into two copies centred at ±${fmt(fc)} Hz.`);

  return (
    <ViewLayout
      formula={
        <>
          <Tex block tex={`A\\,g\\!\\left(\\tfrac{t-t_0}{w}\\right) \\;\\Longleftrightarrow\\; A\\,w\\,G(wf)\\,e^{-j2\\pi f t_0}${modulate ? `,\\qquad x(t)\\cos(2\\pi f_c t) \\Longleftrightarrow \\tfrac12\\big[X(f-f_c)+X(f+f_c)\\big]` : ""}`} />
          <div className="ss-formula-row">
            <Tex tex={PAIR_TEX[sig.shape]} />
            <Tex tex={signalTex(sig, modulate ? "s(t)" : "x(t)")} />
            <Tex tex={`X(0) = \\int x(t)\\,dt = ${texNum(X(0)[0], 4)}`} />
          </div>
        </>
      }
      note={notes.join(" ") || "Change the width, shift or reversal, or turn on modulation, and watch the spectrum respond."}
      inspector={
        <>
          <Select
            label="Course example"
            value=""
            options={[["", "Choose an example…"], ...Object.entries(EXAMPLES).map(([id, e]) => [id, e.label])]}
            onChange={(id) => {
              const e = EXAMPLES[id];
              if (!e) return;
              setSig({ amp: 1, shift: 0, reverse: false, ...e.sig });
              setModulate(e.modulate);
              if (e.fc) setFc(e.fc);
            }}
          />
          <SignalPicker title="Signal" value={sig} onChange={setSig} shapes={SHAPES_WITH_FT} />
          <fieldset className="ss-group">
            <legend>Modulation</legend>
            <Toggle label="Multiply by cos(2π f_c t)" checked={modulate} onChange={setModulate} />
            <Slider label="Carrier f_c" value={fc} min={0.5} max={10} step={0.1} unit="Hz" positive disabled={!modulate} onChange={setFc} />
          </fieldset>
        </>
      }
      readouts={[
        { id: "x0", label: "X(0) = ∫x dt", value: X(0)[0], reason: "Closed-form pair. No solver covers continuous transforms." },
        { id: "et", label: "Energy ∫|x|² dt", value: energyT, reason: `Trapezoid over ${fmt(-half)}…${fmt(half)} s.` },
        { id: "ef", label: "Energy ∫|X|² df", value: energyF, reason: "Parseval: should match ∫|x|² dt, up to the plotted band." },
        {
          id: "dft",
          label: "Strongest non-DC DFT bin",
          value: dft.dominantHz,
          unit: "Hz",
          solver: "dft_spectrum",
          params: { samples, fs_hz: FS },
        },
      ]}
    >
      <Plot xLabel="t (s)" series={[{ id: "x", label: "x(t)", style: "primary", points: TS.map((t, i) => [t, xt[i]]) }]} ariaLabel="Signal in time" />
      <Plot
        xLabel="f (Hz)"
        yLabel="|X(f)|"
        series={[{ id: "m", label: "|X(f)|", style: "primary", points: fs.map((f, i) => [f, mags[i]]) }]}
        ariaLabel="Magnitude spectrum"
      />
      <Plot
        height={150}
        xLabel="f (Hz)"
        yLabel="∠X(f) rad"
        yDomain={[-Math.PI, Math.PI]}
        series={[{ id: "p", label: "phase", style: "secondary", points: fs.map((f, i) => [f, phase[i]]) }]}
        ariaLabel="Phase spectrum"
      />
    </ViewLayout>
  );
}
