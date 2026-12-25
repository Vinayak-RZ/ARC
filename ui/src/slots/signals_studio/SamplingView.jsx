import { useMemo, useRef, useState } from "react";
import { useShared } from "./shared.jsx";
import { linspace, sinc } from "../../studio-engine/signals/library.js";
import { aliasOf, holdResponse, reconstruct, sample } from "../../studio-engine/signals/fourier.js";
import { Plot, fmt } from "./Plot.jsx";
import { tonesSampling, typedSampling } from "../../studio-engine/signals/sampling.js";
import { ExprInput, FreqSlider, Select, Slider, Tex, Toggle, ViewLayout, texNum, texText, useAnimate, useFreq } from "./parts.jsx";
import { HELP } from "./help.js";

const KS = [-3, -2, -1, 0, 1, 2, 3];

const RECON = [
  ["ideal", "Ideal low-pass at fₛ/2 (sinc interpolation)"],
  ["zoh", "Zero-order hold (staircase)"],
  ["foh", "First-order hold (straight lines)"],
];
const RECON_NAME = { ideal: "ideal reconstruction", zoh: "zero-order hold", foh: "first-order hold" };

// The Module 4 example: x(t) = sinc²(5t) has bandwidth 5 Hz, so the Nyquist rate is 10 Hz.
const EXAMPLES = {
  m4nyq: { label: "sinc²(5t) at the Nyquist rate, 10 Hz", set: { mode: "pulse", B: 5, fs: 10, recon: "ideal", anti_alias: false } },
  m4under: { label: "sinc²(5t) undersampled at 5 Hz", set: { mode: "pulse", B: 5, fs: 5, recon: "ideal", anti_alias: false } },
  m4over: { label: "sinc²(5t) oversampled at 20 Hz", set: { mode: "pulse", B: 5, fs: 20, recon: "ideal", anti_alias: false } },
  zoh: { label: "sinc²(5t) at 20 Hz, zero-order hold", set: { mode: "pulse", B: 5, fs: 20, recon: "zoh", anti_alias: false } },
  aa: { label: "sinc²(5t) at 5 Hz with an anti-aliasing filter", set: { mode: "pulse", B: 5, fs: 5, recon: "ideal", anti_alias: true } },
};

const MODES = [
  ["tone", "Tone"],
  ["pulse", "Pulse"],
  ["typed", "Typed x(t)"],
  ["tones", "Tones"],
];
const STARTERS = ["exp(-abs(t))", "sinc(4t)", "sinc(2t)^2", "sinc(2t)*cos(2*pi*3t)", "rect(t)", "exp(-t^2)"];
const MAX_TONES = 8;
const DEFAULT_TONES = [
  { f: 1, amp: 1 },
  { f: 3, amp: 0.5 },
];

export function SamplingView() {
  const [mode, setMode] = useShared("mode", "tone");
  const [f, setF] = useShared("f", 3);
  const [B, setB] = useShared("B", 2);
  const [fs, setFs] = useShared("fs", 4);
  const [recon, setRecon] = useShared("recon", "ideal");
  const [antiAlias, setAntiAlias] = useShared("anti_alias", false);
  const [expr, setExpr] = useShared("expr", "exp(-abs(t))");
  const [tones, setTones] = useShared("tones", DEFAULT_TONES);
  const setters = { mode: setMode, B: setB, fs: setFs, recon: setRecon, anti_alias: setAntiAlias };
  // Start, tone: time flows at ¼ speed, so the samples march across and the alias runs at its own rate.
  // Start, pulse: fₛ sweeps between B and 3B every 10 s, so the spectrum copies pull apart and overlap.
  const [tau, setTau] = useState(0);
  const clock = useRef(0);
  const running = useAnimate((dt) => {
    clock.current += dt;
    if (mode === "tone") setTau((v) => v + dt / 4);
    else if (mode === "pulse") setFs(Math.round(10 * B * (2 + Math.sin((2 * Math.PI * clock.current) / 10))) / 10);
  });
  // Typed x(t) and a sum of tones: the same analysis as compute.py typed_sampling / tones_sampling.
  const typed = useMemo(() => (mode === "typed" ? typedSampling({ expr, fs, recon, anti_alias: antiAlias }) : null), [mode, expr, fs, recon, antiAlias]);
  const toneSet = useMemo(() => (mode === "tones" ? tonesSampling({ tones, fs, recon, anti_alias: antiAlias }) : null), [mode, tones, fs, recon, antiAlias]);
  const typedOk = typed && !typed.error;
  const band = mode === "tone" ? f : mode === "pulse" ? B : mode === "tones" ? toneSet.fMax : typedOk ? typed.band : 1;
  const { aliasHz, nyquistOk } = aliasOf(band, fs);
  const check = { f_signal_hz: band, fs_hz: fs };
  const [err, setErr] = useState(NaN);
  const { k, u } = useFreq();

  const removed = antiAlias && mode === "tone" && f >= fs / 2;
  const note = antiAlias
    ? mode === "tone"
      ? removed
        ? `The anti-aliasing filter removes the ${fmt(f)} Hz tone (it is above fₛ/2 = ${fmt(fs / 2)} Hz), so nothing is sampled: no alias, but no signal either.`
        : "The tone is below fₛ/2, so the anti-aliasing filter passes it untouched."
      : nyquistOk
        ? "Nothing above fₛ/2 to remove, so the anti-aliasing filter changes nothing."
        : `The filter cuts everything above fₛ/2 = ${fmt(fs / 2)} Hz before sampling: the copies no longer overlap, so there is no aliasing, only the lost band.`
    : nyquistOk
      ? recon === "ideal"
        ? "The copies of the spectrum don't overlap, so an ideal low-pass at fₛ/2 gets the original back."
        : `A ${RECON_NAME[recon]} is easy to build but it isn't ideal: its gain |${recon === "zoh" ? "sinc" : "sinc²"}(f/fₛ)| droops in the band and lets the copies leak through. Oversampling shrinks both.`
      : mode === "tone"
        ? `Undersampled: the samples fit a ${fmt(aliasHz)} Hz cosine just as well as the ${fmt(f)} Hz one, and reconstruction returns the alias.`
        : "Undersampled: neighbouring copies overlap inside ±fₛ/2, and that folded energy can't be removed.";

  const bl = typedOk && typed.bw.limited;
  const newNote =
    mode === "typed"
      ? !typedOk
        ? typed.error
        : bl
          ? nyquistOk
            ? `x(t) is band-limited with band edge B = ${fmt(band)} Hz (read from the formula), so fₛ ≥ 2B = ${fmt(2 * band)} Hz keeps the copies apart.`
            : `Below the Nyquist rate 2B = ${fmt(2 * band)} Hz: copies of X(f) overlap and the band edge folds to ${fmt(aliasHz)} Hz.`
          : null
      : mode === "tones"
        ? nyquistOk
          ? `Every tone is below fₛ/2 = ${fmt(fs / 2)} Hz, so each is reproduced at its own frequency.`
          : `Tones above fₛ/2 = ${fmt(fs / 2)} Hz fold back: ${toneSet.tones.map((t, i) => `${fmt(t.f)} → ${fmt(toneSet.aliases[i])} Hz`).join(", ")}.`
        : null;
  const readouts =
    mode === "typed"
      ? typedReadouts(typed, fs, recon, aliasHz, nyquistOk)
      : mode === "tones"
        ? [
            { id: "ok", label: "Meets Nyquist", value: nyquistOk, solver: "sampling_alias_tones", key: "nyquist_ok", params: { f_hz: tones.map((t) => t.f), fs_hz: fs } },
            { id: "alias", label: "Highest tone appears at", value: aliasHz, unit: "Hz", solver: "sampling_alias", params: { f_signal_hz: band, fs_hz: fs } },
            { id: "rate", label: "Nyquist rate", value: 2 * band, unit: "Hz", reason: "2 × the highest tone." },
            { id: "per", label: "fₛ / f_max", value: fs / band, reason: "fₛ divided by the highest tone frequency." },
            { id: "err", label: "Max reconstruction error", value: toneSet.err, reason: `Largest |x(t) − x̂(t)| over the plotted window, ${RECON_NAME[recon]}.` },
            {
              id: "aliases",
              label: "Each tone appears at",
              value: toneSet.aliases,
              unit: "Hz",
              text: tones.map((t, i) => `${fmt(t.f, 4)} → ${fmt(toneSet.aliases[i], 4)}`).join(", "),
              solver: "sampling_alias_tones",
              key: "aliases",
              params: { f_hz: tones.map((t) => t.f), fs_hz: fs },
            },
          ]
        : null;

  return (
    <ViewLayout
      help={HELP.sampling}
      formula={
        <>
          <Tex block tex={`x_s(t) = \\sum_n x(nT_s)\\,\\delta(t - nT_s) \\;\\Longleftrightarrow\\; X_s(f) = f_s \\sum_k X(f - k f_s)`} />
          <div className="ss-formula-row">
            <Tex tex={`f_s = ${texNum(fs)}\\ \\text{Hz},\\ T_s = ${texNum(1 / fs)}\\ \\text{s}`} />
            <Tex
              tex={
                mode === "typed" && typedOk && !typed.bw.limited
                  ? `\\text{not band-limited: } 2B_{99\\%} = ${texNum(2 * band)}\\ \\text{Hz}`
                  : `f_s ${nyquistOk ? "\\ge" : "<"} 2${mode === "tone" ? "f" : mode === "tones" ? "f_{\\max}" : "B"} = ${texNum(2 * band)}\\ \\text{Hz}`
              }
            />
            {mode === "typed" && typedOk ? <Tex tex={`x(t) = \\texttt{${texText(expr)}}`} /> : null}
            {mode === "tone" ? <Tex tex={`f_{\\text{alias}} = |f - f_s\\,\\mathrm{round}(f/f_s)| = ${texNum(aliasHz)}\\ \\text{Hz}`} /> : null}
            {recon === "zoh" ? <Tex tex={`H_{\\text{ZOH}}(f) = T_s\\,\\mathrm{sinc}(f/f_s)\\,e^{-j\\pi f T_s}`} /> : null}
            {recon === "foh" ? <Tex tex={`H_{\\text{FOH}}(f) = T_s\\,\\mathrm{sinc}^2(f/f_s)`} /> : null}
          </div>
        </>
      }
      note={mode === "typed" || mode === "tones" ? newNote : note}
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
          <div className="ss-segment" role="radiogroup" aria-label="Signal">
            {MODES.map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={mode === id} className={mode === id ? "is-active" : ""} onClick={() => setMode(id)}>
                {label}
              </button>
            ))}
          </div>
          {mode === "tone" ? <FreqSlider label="Tone frequency f" value={f} min={0.2} max={20} step={0.1} positive onChange={setF} /> : null}
          {mode === "pulse" ? <FreqSlider label="Bandwidth B" value={B} min={0.2} max={10} step={0.1} positive onChange={setB} /> : null}
          {mode === "typed" ? <ExprInput label="Signal x(t)" value={expr} onChange={setExpr} starters={STARTERS} /> : null}
          {mode === "tones" ? <ToneList tones={tones} onChange={setTones} /> : null}
          <FreqSlider label="Sampling rate fₛ" value={fs} min={0.5} max={40} step={0.1} positive onChange={setFs} />
          <div className="ss-row">
            <button type="button" className="ss-button" onClick={() => setFs(Number((2 * band).toFixed(2)))}>
              Set fₛ = 2·{mode === "tone" ? "f" : mode === "tones" ? "f_max" : "B"}
            </button>
            <button type="button" className="ss-button" onClick={() => setFs(Number((5 * band).toFixed(2)))}>
              Oversample ×5
            </button>
          </div>
          <Select label="Reconstruction" value={recon} options={RECON} onChange={setRecon} />
          <Toggle label="Anti-aliasing filter before sampling (ideal low-pass at fₛ/2)" checked={antiAlias} onChange={setAntiAlias} />
        </>
      }
      readouts={readouts || [
        { id: "ok", label: "Meets Nyquist", value: nyquistOk, solver: "sampling_alias", key: "nyquist_ok", params: check },
        {
          id: "alias",
          label: mode === "tone" ? "Apparent frequency" : "Band edge folds to",
          value: aliasHz,
          unit: "Hz",
          solver: "sampling_alias",
          params: check,
        },
        { id: "rate", label: "Nyquist rate", value: 2 * band, unit: "Hz", reason: "2 × highest frequency present." },
        { id: "per", label: mode === "tone" ? "Samples per cycle" : "fₛ / B", value: fs / band, reason: "fₛ divided by the signal frequency." },
        { id: "err", label: "Max reconstruction error", value: err, reason: `Largest |x(t) − x̂(t)| over the plotted window, ${RECON_NAME[recon]}.` },
      ]}
    >
      {mode === "typed" ? (
        typedOk ? <TypedPlots a={typed} fs={fs} recon={recon} nyquistOk={nyquistOk || !bl} k={k} u={u} /> : null
      ) : mode === "tones" ? (
        <TonesPlots a={toneSet} fs={fs} recon={recon} nyquistOk={nyquistOk} k={k} u={u} />
      ) : mode === "tone" ? (
        <Tone f={f} fs={fs} aliasHz={aliasHz} nyquistOk={nyquistOk} t0={tau} slow={running} recon={recon} removed={removed} onError={setErr} k={k} u={u} />
      ) : (
        <Pulse B={B} fs={fs} nyquistOk={nyquistOk} recon={recon} antiAlias={antiAlias} onError={setErr} k={k} u={u} />
      )}
    </ViewLayout>
  );
}

/** Report a number to the parent after render, only when it changes. */
function useReport(value, onChange) {
  const last = useRef(NaN);
  if (!Object.is(last.current, value)) {
    last.current = value;
    queueMicrotask(() => onChange(value));
  }
}

function holdCurve(recon, fMax, fs, peak, k) {
  if (recon === "ideal") return [];
  return [
    {
      id: "hold",
      label: `${recon === "zoh" ? "ZOH" : "FOH"} gain ${recon === "zoh" ? "|sinc(f/fₛ)|" : "sinc²(f/fₛ)"}`,
      style: "warn",
      dashed: true,
      width: 1.5,
      points: linspace(-fMax, fMax, 801).map((v) => [v * k, peak * holdResponse(recon, v, fs)]),
    },
  ];
}

function Tone({ f, fs, aliasHz, nyquistOk, t0, slow, recon, removed, onError, k, u }) {
  const T = Math.min(4, Math.max(0.5, 3 / Math.min(f, aliasHz > 1e-6 ? aliasHz : f)));
  const ts = linspace(t0, t0 + T, 1201);
  const x = (t) => (removed ? 0 : Math.cos(2 * Math.PI * f * t));
  const xOrig = (t) => Math.cos(2 * Math.PI * f * t);
  // One sample before the window, so a hold has something to hold at the left edge.
  const { ts: tn, xs } = sample(x, fs, t0 - 1 / fs, t0 + T);
  const shownT = tn.filter((t) => t >= t0);
  const apparent = removed ? 0 : aliasHz;
  const rebuilt = (t) => (removed ? 0 : recon === "ideal" ? Math.cos(2 * Math.PI * aliasHz * t) : reconstruct(recon, tn, xs, fs, t));
  const out = ts.map(rebuilt);
  useReport(Math.max(...ts.map((t, i) => Math.abs(out[i] - xOrig(t)))), onError);
  const fMax = Math.max(1.6 * f, 2.5 * fs);
  const lines = KS.flatMap((kk) => [f + kk * fs, -f + kk * fs].map((c) => [c * k, 0.5]));
  return (
    <>
      <Plot
        xLabel={slow ? "t (s), ¼ speed" : "t (s)"}
        xDomain={[t0, t0 + T]}
        yDomain={[-1.2, 1.2]}
        series={[
          { id: "x", label: `x(t) = cos 2π·${fmt(f)}t`, style: "muted", points: ts.map((t) => [t, xOrig(t)]) },
          {
            id: "r",
            label: removed ? "after the anti-aliasing filter: 0" : recon === "ideal" ? `reconstructed: ${fmt(apparent)} Hz` : RECON_NAME[recon],
            style: nyquistOk || removed ? "primary" : "secondary",
            points: ts.map((t, i) => [t, out[i]]),
          },
          { id: "s", label: "samples", style: "primary", kind: "stem", points: shownT.map((t) => [t, x(t)]) },
        ]}
        ariaLabel="Tone, its samples and the reconstruction"
      />
      <Plot
        height={170}
        xLabel={u === "Hz" ? "f (Hz)" : "ω (rad/s)"}
        xDomain={[-fMax * k, fMax * k]}
        yDomain={[0, 0.7]}
        bands={[{ from: (-fs / 2) * k, to: (fs / 2) * k, style: "primary" }]}
        markers={
          removed
            ? []
            : [
                { x: aliasHz * k, label: "alias", style: nyquistOk ? "primary" : "down" },
                { x: -aliasHz * k, style: nyquistOk ? "primary" : "down" },
              ]
        }
        series={[
          { id: "copies", label: "copies at f + k·fₛ", style: "muted", kind: "stem", hollow: true, points: removed ? [] : lines.filter(([c]) => Math.abs(c) <= fMax * k) },
          { id: "orig", label: removed ? "±f (removed by the filter)" : "±f", style: "primary", kind: "stem", hollow: removed, points: [[f * k, 0.5], [-f * k, 0.5]] },
          ...holdCurve(recon, fMax, fs, 0.5, k),
        ]}
        ariaLabel="Spectrum with copies and the Nyquist band"
      />
    </>
  );
}

/** sinc²(Bt) after an ideal low-pass at fc: the inverse transform of its triangle spectrum cut at ±fc. */
export function filteredPulse(B, fc) {
  const c = Math.min(B, fc);
  return (t) => {
    // x(t) = (2/B)∫₀^c (1 − f/B) cos(2πft) df
    if (Math.abs(t) < 1e-9) return (2 / B) * (c - (c * c) / (2 * B));
    const a = 2 * Math.PI * t;
    return (2 / B) * (Math.sin(a * c) / a - (1 / B) * ((c * Math.sin(a * c)) / a + (Math.cos(a * c) - 1) / (a * a)));
  };
}

function Pulse({ B, fs, nyquistOk, recon, antiAlias, onError, k, u }) {
  // x(t) = sinc²(Bt) has a triangular spectrum (1/B)·Λ(f/B) that ends exactly at ±B.
  const x0 = (t) => sinc(B * t) ** 2;
  const x = useMemo(() => (antiAlias ? filteredPulse(B, fs / 2) : x0), [antiAlias, B, fs]); // eslint-disable-line react-hooks/exhaustive-deps
  const T = 4 / B;
  const ts = useMemo(() => linspace(-T, T, 801), [T]);
  const { ts: tn, xs } = useMemo(() => sample(x, fs, -12, 12), [x, fs]);
  const recons = useMemo(() => ts.map((t) => reconstruct(recon, tn, xs, fs, t)), [ts, tn, xs, fs, recon]);
  const shown = tn.map((t, i) => [t, xs[i]]).filter(([t]) => t >= -T && t <= T);
  const fMax = Math.max(2 * B, 1.6 * fs);
  const fs_ = linspace(-fMax, fMax, 1201);
  const tri = (v) => (antiAlias && Math.abs(v) > fs / 2 ? 0 : Math.max(0, 1 - Math.abs(v) / B));
  const copies = KS.filter((kk) => kk !== 0).map((kk) => ({
    id: `k${kk}`,
    style: "muted",
    points: fs_.map((v) => [v * k, tri(v - kk * fs)]),
  }));
  copies[0].label = "copies X(f − k·fₛ)";
  const total = fs_.map((v) => [v * k, KS.reduce((s, kk) => s + tri(v - kk * fs), 0)]);
  const err = Math.max(...recons.map((r, i) => Math.abs(r - x0(ts[i]))));
  useReport(err, onError);

  return (
    <>
      <Plot
        xLabel="t (s)"
        xDomain={[-T, T]}
        series={[
          { id: "x", label: "x(t) = sinc²(Bt)", style: "muted", points: ts.map((t) => [t, x0(t)]) },
          ...(antiAlias ? [{ id: "xf", label: "after the anti-aliasing filter", style: "positive", points: ts.map((t) => [t, x(t)]) }] : []),
          { id: "r", label: `${RECON_NAME[recon]} (max error ${fmt(err, 2)})`, style: nyquistOk || antiAlias ? "primary" : "secondary", points: ts.map((t, i) => [t, recons[i]]) },
          { id: "s", label: "samples", style: "primary", kind: "stem", points: shown },
        ]}
        ariaLabel="Pulse, its samples and the reconstruction"
      />
      <Plot
        height={170}
        xLabel={u === "Hz" ? "f (Hz)" : "ω (rad/s)"}
        yLabel="B·Xₛ/fₛ"
        xDomain={[-fMax * k, fMax * k]}
        bands={[{ from: (-fs / 2) * k, to: (fs / 2) * k, style: nyquistOk || antiAlias ? "primary" : "warn" }]}
        series={[
          ...copies,
          { id: "orig", label: "X(f)", style: "primary", points: fs_.map((v) => [v * k, tri(v)]) },
          { id: "sum", label: "sampled spectrum", style: "secondary", points: total },
          ...holdCurve(recon, fMax, fs, 1, k),
        ]}
        ariaLabel="Spectrum copies and their sum"
      />
    </>
  );
}

function typedReadouts(a, fs, recon, aliasHz, nyquistOk) {
  if (!a || a.error) return [{ id: "err", label: "Max reconstruction error", value: NaN, reason: a?.error || "No signal." }];
  const bl = a.bw.limited;
  const band = a.band;
  const check = { f_signal_hz: band, fs_hz: fs };
  const nbl = bl ? "" : `Not band-limited: ${a.bw.reason}.`;
  return [
    bl
      ? { id: "ok", label: "Meets Nyquist", value: nyquistOk, solver: "sampling_alias", key: "nyquist_ok", params: check }
      : { id: "ok", label: "Meets Nyquist", value: false, reason: `${nbl} Some of the spectrum always folds back, whatever fₛ.` },
    bl
      ? { id: "alias", label: "Band edge folds to", value: aliasHz, unit: "Hz", solver: "sampling_alias", params: check }
      : { id: "alias", label: "99 % band edge folds to", value: aliasHz, unit: "Hz", reason: "Folded from the 99 % energy bandwidth, which is a numerical estimate that no solver checks." },
    bl
      ? { id: "rate", label: "Nyquist rate", value: 2 * band, unit: "Hz", reason: "2 × the band edge B read from the formula." }
      : { id: "rate", label: "Nyquist rate", value: null, text: "none", reason: `${nbl} 2 × the 99 % energy bandwidth is ${fmt(2 * band)} Hz.` },
    { id: "per", label: "fₛ / B", value: band > 0 ? fs / band : Infinity, reason: bl ? "fₛ divided by the band edge." : "fₛ divided by the 99 % energy bandwidth." },
    { id: "err", label: "Max reconstruction error", value: a.err, reason: `Largest |x(t) − x̂(t)| over the plotted window, ${RECON_NAME[recon]}; samples cover a wider window.` },
    {
      id: "bw",
      label: bl ? "Band edge B" : "99 % energy bandwidth",
      value: band,
      unit: "Hz",
      reason: bl
        ? "Exact, read from the formula: cos(2πft) is a line at f, sinc(at) ends at |a|/2, products add band edges, sums take the larger."
        : "Numerical: the f below which 99 % of ∫|X(f)|² df lies (X(f) by a numerical transform).",
    },
    { id: "bl", label: "Band-limited", value: bl, text: bl ? "yes" : "no", reason: bl ? "Read from the formula." : nbl },
  ];
}

/** Tones as rows of frequency and amplitude, 1 to 8 of them. */
function ToneList({ tones, onChange }) {
  const set = (i, patch) => onChange(tones.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  return (
    <fieldset className="ss-group">
      <legend>Tones</legend>
      {tones.map((t, i) => (
        <div key={i} className="ss-tone">
          <FreqSlider label={`f${i + 1}`} value={t.f} min={0.2} max={20} step={0.1} positive onChange={(v) => set(i, { f: v })} />
          <Slider label={`A${i + 1}`} value={t.amp} min={-2} max={2} step={0.05} onChange={(v) => set(i, { amp: v })} />
          <button type="button" className="ss-button" aria-label={`Remove tone ${i + 1}`} disabled={tones.length < 2} onClick={() => onChange(tones.filter((_, j) => j !== i))}>
            ×
          </button>
        </div>
      ))}
      <div className="ss-row">
        <button
          type="button"
          className="ss-button"
          disabled={tones.length >= MAX_TONES}
          onClick={() => onChange([...tones, { f: Number((Math.max(...tones.map((t) => t.f)) + 1).toFixed(2)), amp: 0.5 }])}
        >
          + Tone
        </button>
      </div>
    </fieldset>
  );
}

function timePlot(ts, xo, rebuilt, tn, xs, recon, nyquistOk, label) {
  const lo = ts[0];
  const hi = ts[ts.length - 1];
  return (
    <Plot
      xLabel="t (s)"
      xDomain={[lo, hi]}
      series={[
        { id: "x", label, style: "muted", points: ts.map((t, i) => [t, xo[i]]) },
        { id: "r", label: RECON_NAME[recon], style: nyquistOk ? "primary" : "secondary", points: ts.map((t, i) => [t, rebuilt[i]]) },
        { id: "s", label: "samples", style: "primary", kind: "stem", points: tn.map((t, i) => [t, xs[i]]).filter(([t]) => t >= lo && t <= hi) },
      ]}
      ariaLabel={`${label}, its samples and the ${RECON_NAME[recon]}. Hover for values at t.`}
    />
  );
}

/** A typed x(t): time with samples and reconstruction; |X(f)|, its replicas at k·fₛ and their sum. */
function TypedPlots({ a, fs, recon, nyquistOk, k, u }) {
  const bl = a.bw.limited;
  const fMax = Math.max(1.6 * fs, 2 * a.band, 1e-3);
  // |X| on one grid wide enough for every shift, then read off at f − k·fₛ (linear interpolation).
  const spec = useMemo(() => {
    const step = (2 * fMax) / 600;
    const lo = -fMax - 3 * fs;
    const n = Math.ceil((2 * fMax + 6 * fs) / step) + 1;
    const grid = Array.from({ length: n }, (_, i) => a.X(lo + i * step));
    const at = (f) => {
      const p = (f - lo) / step;
      const i = Math.max(0, Math.min(n - 2, Math.floor(p)));
      const r = p - i;
      return [grid[i][0] * (1 - r) + grid[i + 1][0] * r, grid[i][1] * (1 - r) + grid[i + 1][1] * r];
    };
    const fg = linspace(-fMax, fMax, 601);
    return { fg, at };
  }, [a, fMax, fs]);
  const { fg, at } = spec;
  const copies = KS.filter((kk) => kk !== 0).map((kk, i) => ({
    id: `k${kk}`,
    label: i === 0 ? "replicas |X(f − k·fₛ)|" : undefined,
    style: "muted",
    points: fg.map((v) => [v * k, Math.hypot(...at(v - kk * fs))]),
  }));
  const total = fg.map((v) => {
    const z = KS.reduce((acc, kk) => {
      const [re, im] = at(v - kk * fs);
      return [acc[0] + re, acc[1] + im];
    }, [0, 0]);
    return [v * k, Math.hypot(...z)];
  });
  return (
    <>
      {!bl ? (
        <p className="ss-warn" role="status">
          Not band-limited: {a.bw.reason}. Some of X(f) always folds back, whatever fₛ. 99 % of the energy lies below {fmt(a.b99 * k)} {u}, so fₛ ≥{" "}
          {fmt(2 * a.b99 * k)} {u} keeps the aliasing small.
        </p>
      ) : null}
      {timePlot(a.ts, a.xo, a.rebuilt, a.tn, a.xs, recon, nyquistOk, "x(t)")}
      <Plot
        height={170}
        xLabel={u === "Hz" ? "f (Hz)" : "ω (rad/s)"}
        yLabel="|X|"
        xDomain={[-fMax * k, fMax * k]}
        bands={[{ from: (-fs / 2) * k, to: (fs / 2) * k, style: nyquistOk ? "primary" : "warn" }]}
        markers={[
          { x: a.band * k, label: bl ? "B" : "B₉₉", style: "primary" },
          { x: -a.band * k, style: "primary" },
        ]}
        series={[
          ...copies,
          { id: "orig", label: "|X(f)|", style: "primary", points: fg.map((v) => [v * k, Math.hypot(...at(v))]) },
          { id: "sum", label: "sampled |Σ X(f − k·fₛ)|", style: "secondary", points: total },
        ]}
        ariaLabel={`Spectrum |X(f)| with replicas at multiples of fs = ${fmt(fs)} Hz and their sum; band edge ${fmt(a.band)} Hz. Hover for values at f.`}
      />
    </>
  );
}

/** A sum of tones: time with samples and reconstruction; lines at ±fᵢ and their replicas. */
function TonesPlots({ a, fs, recon, nyquistOk, k, u }) {
  const fMax = Math.max(1.6 * a.fMax, 2.5 * fs);
  const lines = a.tones.flatMap(({ f, amp }) => [f, -f].map((c) => [c * k, Math.abs(amp) / 2]));
  const reps = a.tones.flatMap(({ f, amp }) => KS.filter((kk) => kk !== 0).flatMap((kk) => [f + kk * fs, -f + kk * fs].map((c) => [c * k, Math.abs(amp) / 2])));
  return (
    <>
      {timePlot(a.ts, a.xo, a.rebuilt, a.tn, a.xs, recon, nyquistOk, "x(t) = Σ Aᵢ cos 2πfᵢt")}
      <Plot
        height={170}
        xLabel={u === "Hz" ? "f (Hz)" : "ω (rad/s)"}
        xDomain={[-fMax * k, fMax * k]}
        bands={[{ from: (-fs / 2) * k, to: (fs / 2) * k, style: nyquistOk ? "primary" : "warn" }]}
        markers={a.aliases.flatMap((al) => [{ x: al * k, style: nyquistOk ? "primary" : "down" }, { x: -al * k, style: nyquistOk ? "primary" : "down" }])}
        series={[
          { id: "copies", label: "replicas ±fᵢ + k·fₛ", style: "muted", kind: "stem", hollow: true, points: reps.filter(([c]) => Math.abs(c) <= fMax * k) },
          { id: "orig", label: "tones ±fᵢ", style: "primary", kind: "stem", points: lines },
        ]}
        ariaLabel={`Line spectrum of the tones with replicas at multiples of fs = ${fmt(fs)} Hz; markers at the apparent frequencies. Hover for values at f.`}
      />
    </>
  );
}
