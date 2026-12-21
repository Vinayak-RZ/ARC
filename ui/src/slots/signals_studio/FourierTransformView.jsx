import { useMemo, useRef, useState } from "react";
import { useShared } from "./shared.jsx";
import { makeSignal, transformOf, linspace, support, featureScale, signalImpulses, unitImpulses, impulseArrows } from "../../studio-engine/signals/library.js";
import { exprExtent } from "../../studio-engine/signals/expr.js";
import { trapz } from "../../studio-engine/signals/convolve.js";
import { depositImpulses, dftMagnitude, essentialBandwidth, impulseTransform, numericTransform } from "../../studio-engine/signals/fourier.js";
import { Plot, fmt } from "./Plot.jsx";
import { CursorReadout, FreqSlider, QUAD_SHAPES, Select, SignalPicker, Tex, Toggle, ViewLayout, quadSig, signalTex, texNum, useAnimate, useFreq } from "./parts.jsx";
import { HELP } from "./help.js";

const SHAPES_WITH_FT = ["rect", "tri", "gaussian", "exp", "sinc", "custom"];
const PAIR_TEX = {
  rect: "\\mathrm{rect}(t) \\;\\Longleftrightarrow\\; \\mathrm{sinc}(f)",
  tri: "\\Lambda(t) \\;\\Longleftrightarrow\\; \\mathrm{sinc}^2(f)",
  gaussian: "e^{-\\pi t^2} \\;\\Longleftrightarrow\\; e^{-\\pi f^2}",
  exp: "e^{-t}u(t) \\;\\Longleftrightarrow\\; \\frac{1}{1 + j2\\pi f}",
  sinc: "\\mathrm{sinc}(t) \\;\\Longleftrightarrow\\; \\mathrm{rect}(f)\\quad(\\text{duality: the rect} \\leftrightarrow \\text{sinc pair, read backwards})",
  custom: "X(f) = \\int x(t)\\,e^{-j2\\pi f t}\\,dt\\ \\text{(computed numerically)}",
};

// Worked examples from the course modules, in the studio's terms (a = 1/w, f_c = ω/2π).
const EXAMPLES = {
  typed: { label: "Typed: e^(−2t)u(t)", sig: { shape: "custom", width: 1, expr: "exp(-2t)*u(t)" }, modulate: false },
  exp_param_a_3: { label: "Typed with a parameter: e^(−at)u(t), a = 3", sig: { shape: "custom", width: 1, expr: "exp(-a t)*u(t)", vars: { a: 3 } }, modulate: false },
  delta_minus_exp: { label: "δ(t) − e^(−t)u(t) ↔ j2πf/(1 + j2πf): a high-pass", sig: { shape: "custom", width: 1, expr: "delta(t) - exp(-t)*u(t)" }, modulate: false },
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

/** X(f) = A·w·G(σwf)·e^(−j2πf t₀) for x(t) = A·g(σ(t − t₀)/w), from G = transform of g. */
function scaled(G, { amp, width, shift, reverse }) {
  const sigma = reverse ? -1 : 1;
  return (f) => {
    const [gr, gi] = G(sigma * width * f);
    const c = Math.cos(-2 * Math.PI * f * shift);
    const sn = Math.sin(-2 * Math.PI * f * shift);
    return [amp * width * (gr * c - gi * sn), amp * width * (gr * sn + gi * c)];
  };
}

const SIGNAL_INIT = { shape: "rect", amp: 1, width: 1, shift: 0, reverse: false, expr: "exp(-2t)*u(t)" };

export function FourierTransformView() {
  const [sig, setSig] = useShared("signal", SIGNAL_INIT);
  const [modulate, setModulate] = useShared("modulate", false);
  const [fc, setFc] = useShared("fc", 3);
  const [compare, setCompare] = useShared("compare", false);
  const { k, axis, sym, u } = useFreq();
  const custom = sig.shape === "custom";
  const quadParams = { signal: quadSig(sig), f_hz: 0, modulate: modulate ? 1 : 0, fc_hz: fc };
  // Start: swing the shift t₀ between −2 s and +2 s every 8 s. |X(f)| holds still; the phase slope tilts.
  const swing = useRef(0);
  useAnimate((dt) => {
    swing.current += dt;
    const shift = Math.round(200 * Math.sin((2 * Math.PI * swing.current) / 8)) / 100;
    setSig((v) => (v.shift === shift ? v : { ...v, shift }));
  });

  const base = useMemo(() => makeSignal(sig.shape, sig), [sig]);
  // Typed signals have no closed form. Integrate g once per formula (with a margin, so a jump at
  // the edge is integrated across) and cache it; width, shift and reversal then act on it exactly
  // as for the library shapes, so the Start animation doesn't redo the integral every frame.
  const G = useMemo(() => {
    if (!custom) return null;
    const unit = { shape: "custom", expr: sig.expr, vars: sig.vars, amp: 1, width: 1, shift: 0, reverse: false };
    const [a, b] = support("custom", unit);
    const num = numericTransform(makeSignal("custom", unit), a - 0.05 * (b - a), b + 0.05 * (b - a), 2001);
    // Impulses in g transform exactly: δ(t − t₀) ↔ e^(−j2πf t₀).
    const ui = unitImpulses(sig.expr, sig.vars);
    const exact = impulseTransform(ui);
    const raw = ui.length
      ? (u) => {
          const [p, q] = num(u);
          const [r, s] = exact(u);
          return [p + r, q + s];
        }
      : num;
    const cache = new Map();
    return (u) => {
      let v = cache.get(u);
      if (!v) {
        if (cache.size > 60000) cache.clear();
        v = raw(u);
        cache.set(u, v);
      }
      return v;
    };
  }, [custom, sig.expr, sig.vars]);
  const S = useMemo(() => (custom ? scaled(G, sig) : transformOf(sig.shape, sig)), [custom, G, sig]);
  // The same signal with w = 1, no shift and no reversal, for the comparison trace.
  const plain = useMemo(() => ({ ...sig, width: 1, shift: 0, reverse: false }), [sig]);
  const plainX = useMemo(() => makeSignal(plain.shape, plain), [plain]);
  const plainS = useMemo(() => (!compare ? null : custom ? scaled(G, plain) : transformOf(plain.shape, plain)), [compare, custom, G, plain]);
  const x = useMemo(() => (modulate ? (t) => base(t) * Math.cos(2 * Math.PI * fc * t) : base), [base, modulate, fc]);
  // x(t)·cos(2πf_c t) scales each impulse by cos(2πf_c t₀).
  const imps = useMemo(
    () => signalImpulses(sig.shape, sig).map(({ t, w }) => ({ t, w: modulate ? w * Math.cos(2 * Math.PI * fc * t) : w })),
    [sig, modulate, fc],
  );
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
  const scale = featureScale(sig);
  const half = niceUp(Math.max(Math.abs(sa), Math.abs(sb), 0.5 * sig.width) * 1.15);
  const dtWant = Math.min(scale / 100, modulate ? 1 / (20 * Math.abs(fc)) : Infinity);
  const nT = Math.round(Math.min(custom ? 4001 : 20001, Math.max(1201, (2 * half) / dtWant + 1)));
  const TS = useMemo(() => linspace(-half, half, nT), [half, nT]);
  // A typed signal's bandwidth is unknown: show ±8/(its extent), which covers a jump's slow 1/f tail.
  const fMax = niceUp((custom ? 8 / Math.max(1e-3, sb - sa) : 4 / sig.width) + (modulate ? Math.abs(fc) : 0));
  const nF = Math.round(Math.min(custom ? 1201 : 20001, Math.max(1201, 20 * fMax * scale)));
  const fs = useMemo(() => linspace(-fMax, fMax, nF), [fMax, nF]);
  const spec = useMemo(() => fs.map(X), [fs, X]);
  const mags = spec.map(([re, im]) => Math.hypot(re, im));
  const peakMag = Math.max(...mags);
  // Phase means nothing where |X| ≈ 0, so it's left blank below 1% of the peak.
  const phase = spec.map(([re, im], i) => (mags[i] > 1e-2 * peakMag ? Math.atan2(im, re) : NaN));
  const xt = TS.map(x);

  const energyT = trapz(TS, xt.map((v) => v * v));
  // Parseval over a band wide enough to hold nearly all the energy (a jump's |X|² falls only as 1/f²):
  // ±50× the plotted band for closed forms; typed signals use the plotted band and say so.
  const eBand = custom ? fMax : 50 * fMax;
  const energyF = useMemo(() => {
    const grid = linspace(-eBand, eBand, custom ? nF : Math.min(200001, Math.max(20001, Math.round(40 * eBand * scale))));
    return trapz(grid, grid.map((v) => Math.hypot(...X(v)) ** 2));
  }, [X, eBand, custom, nF, scale]);
  const bw = useMemo(() => essentialBandwidth(fs, mags, energyT, 0.95), [fs, mags, energyT]);
  const samples = useMemo(() => depositImpulses(SAMPLE_T.map(x), SAMPLE_T, FS, imps), [x, imps]);
  const dft = useMemo(() => dftMagnitude(samples, FS), [samples]);

  // Cursors: t on the time plot, f on the spectra; sliders for the keyboard, drag on the plots.
  const [tCur, setTCur] = useState(0);
  const [fCur, setFCur] = useState(0.5);
  const tc = Math.min(half, Math.max(-half, tCur));
  const fc0 = Math.min(fMax, Math.max(-fMax, fCur));
  const Xc = X(fc0);
  const arrowSpan = { lo: -half, hi: half, xSpan: 2 * half, ySpan: Math.max(1, ...imps.map((p) => Math.abs(p.w))) };

  const notes = [];
  if (sig.shift) notes.push(`Shift t₀ = ${fmt(sig.shift)} s multiplies X(f) by e^(−j2πf·t₀): the phase gains a slope of ${fmt(-2 * Math.PI * sig.shift)} rad/Hz, and |X(f)| does not change.`);
  if (sig.width !== 1) notes.push(`Width w = ${fmt(sig.width)} s: wider in time is narrower in frequency, and the height scales by w.`);
  if (sig.reverse) notes.push("Reversal x(−t) gives X(−f): for a real signal, the phase flips sign.");
  if (modulate) notes.push(`Multiplying by cos(2π·${fmt(fc)}t) splits the spectrum into two copies centred at ±${fmt(fc)} Hz.`);
  if (custom && exprExtent(sig.expr || "", { vars: sig.vars || {}, impulses: true }).endless) notes.push("This signal doesn't die out, so it is cut to 20 s; its transform is of that piece.");
  if (imps.length) notes.push("An impulse δ(t − t₀) transforms exactly to e^(−j2πf t₀): |X| gets a flat part that never dies out, and the energy is infinite.");
  if (compare) notes.push("The faded traces are the same signal with w = 1, no shift and no reversal: compare to see what the property did.");

  return (
    <ViewLayout
      help={HELP.transform}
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
          <SignalPicker title="Signal" value={sig} onChange={setSig} shapes={SHAPES_WITH_FT} params impulses />
          <fieldset className="ss-group">
            <legend>Modulation</legend>
            <Toggle label="Multiply by cos(2π f_c t)" checked={modulate} onChange={setModulate} />
            <FreqSlider label="Carrier f_c" value={fc} min={0.5} max={10} step={0.1} positive disabled={!modulate} onChange={setFc} />
          </fieldset>
          <Toggle label="Compare with the original (w = 1, no shift)" checked={compare} onChange={setCompare} />
        </>
      }
      readouts={[
        ...(imps.length
          ? [
              {
                id: "x0",
                label: "X(0) = ∫x dt",
                value: X(0)[0],
                reason: "Numerical transform of the ordinary part plus Σ w·e^(−j2πf t₀) for the impulses, exactly. No solver check for typed signals.",
              },
              { id: "et", label: "Energy ∫|x|² dt", value: NaN, text: "∞", reason: "An impulse has infinite energy." },
              { id: "ef", label: "Energy ∫|X|² df", value: NaN, text: "∞", reason: "An impulse has infinite energy. Its |X(f)| never dies out." },
              { id: "bw", label: "95% energy bandwidth", value: NaN, unit: "Hz", text: "—", reason: "An impulse has infinite energy. No band holds 95% of it." },
            ]
          : [
              ...(QUAD_SHAPES.includes(sig.shape)
                ? [
                    { id: "x0", label: "X(0) = ∫x dt", value: X(0)[0], solver: "ct_transform_at", params: quadParams },
                    { id: "et", label: "Energy ∫|x|² dt", value: energyT, solver: "ct_transform_at", key: "energy", params: quadParams },
                  ]
                : [
                    {
                      id: "x0",
                      label: "X(0) = ∫x dt",
                      value: X(0)[0],
                      reason: `${custom ? "Numerical" : "Closed-form"} transform. No solver check for ${custom ? "typed signals" : `${sig.shape} (the plot cuts it to a window)`}.`,
                    },
                    { id: "et", label: "Energy ∫|x|² dt", value: energyT, reason: `Trapezoid over ${fmt(-half)}…${fmt(half)} s.` },
                  ]),
              {
                id: "ef",
                label: "Energy ∫|X|² df",
                value: energyF,
                reason: `Parseval: should match ∫|x|² dt. Summed over ±${fmt(eBand)} Hz${custom ? " (the plotted band), so a signal with jumps comes out a little low" : ""}.`,
              },
              { id: "bw", label: "95% energy bandwidth", value: bw, unit: "Hz", reason: "Smallest B with ∫₋B^B |X|² df ≥ 95% of the energy in time." },
            ]),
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
      <Plot
        xLabel="t (s)"
        series={[
          ...(compare ? [{ id: "x0", label: "original", style: "muted", points: TS.map((t) => [t, plainX(t)]) }] : []),
          { id: "x", label: "x(t)", style: "primary", points: TS.map((t, i) => [t, xt[i]]) },
          ...(imps.length ? [{ id: "xi", label: "δ in x (area)", style: "primary", width: 2, points: impulseArrows(imps, arrowSpan) }] : []),
        ]}
        markers={[{ x: tc, label: "t" }]}
        onDragX={setTCur}
        ariaLabel={`Signal x(t) from ${fmt(-half)} to ${fmt(half)} s${imps.length ? `, with ${imps.length} impulse${imps.length > 1 ? "s" : ""}` : ""}; at t = ${fmt(tc)} s it is ${fmt(x(tc))}`}
      />
      <Plot
        xLabel={axis}
        yLabel={`|X(${sym})|`}
        markers={[
          ...(Number.isFinite(bw) && !imps.length ? [{ x: bw * k, label: "95%", style: "positive" }, { x: -bw * k, style: "positive" }] : []),
          { x: fc0 * k, label: sym },
        ]}
        onDragX={(v) => setFCur(v / k)}
        series={[
          ...(plainS ? [{ id: "m0", label: "original", style: "muted", points: fs.map((f) => [f * k, Math.hypot(...plainS(f))]) }] : []),
          { id: "m", label: `|X(${sym})|`, style: "primary", points: fs.map((f, i) => [f * k, mags[i]]) },
        ]}
        ariaLabel={`Magnitude spectrum |X(${sym})| from ${fmt(-fMax * k)} to ${fmt(fMax * k)} ${u}; peak ${fmt(peakMag)}; at ${sym} = ${fmt(fc0 * k)} it is ${fmt(Math.hypot(...Xc))}`}
      />
      <Plot
        height={150}
        xLabel={axis}
        yLabel={`∠X(${sym}) rad`}
        yDomain={[-Math.PI, Math.PI]}
        markers={[{ x: fc0 * k }]}
        onDragX={(v) => setFCur(v / k)}
        series={[{ id: "p", label: "phase (blank where |X| < 1% of its peak)", style: "secondary", points: fs.map((f, i) => [f * k, phase[i]]) }]}
        ariaLabel={`Phase spectrum of X(${sym}) in radians; at ${sym} = ${fmt(fc0 * k)} it is ${fmt(Math.atan2(Xc[1], Xc[0]))} rad`}
      />
      <div className="ss-cursors">
        <CursorReadout
          label="Cursor t"
          value={tc}
          min={-half}
          max={half}
          step={half / 500}
          unit="s"
          onChange={setTCur}
          readings={[{ label: "x(t)", value: x(tc) }]}
        />
        <CursorReadout
          label={`Cursor ${sym}`}
          value={fc0 * k}
          min={-fMax * k}
          max={fMax * k}
          step={(fMax * k) / 500}
          unit={u}
          onChange={(v) => setFCur(v / k)}
          readings={[
            { label: `|X(${sym})|`, value: Math.hypot(...Xc) },
            { label: `∠X(${sym})`, value: Math.atan2(Xc[1], Xc[0]), unit: "rad" },
          ]}
        />
      </div>
    </ViewLayout>
  );
}
