import { useMemo, useRef, useState } from "react";
import { useShared } from "./shared.jsx";
import { linspace, sinc } from "../../studio-engine/signals/library.js";
import { aliasOf, holdResponse, reconstruct, sample } from "../../studio-engine/signals/fourier.js";
import { Plot, fmt } from "./Plot.jsx";
import { FreqSlider, Select, Tex, Toggle, ViewLayout, texNum, useAnimate, useFreq } from "./parts.jsx";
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

export function SamplingView() {
  const [mode, setMode] = useShared("mode", "tone");
  const [f, setF] = useShared("f", 3);
  const [B, setB] = useShared("B", 2);
  const [fs, setFs] = useShared("fs", 4);
  const [recon, setRecon] = useShared("recon", "ideal");
  const [antiAlias, setAntiAlias] = useShared("anti_alias", false);
  const setters = { mode: setMode, B: setB, fs: setFs, recon: setRecon, anti_alias: setAntiAlias };
  // Start, tone: time flows at ¼ speed, so the samples march across and the alias runs at its own rate.
  // Start, pulse: fₛ sweeps between B and 3B every 10 s, so the spectrum copies pull apart and overlap.
  const [tau, setTau] = useState(0);
  const clock = useRef(0);
  const running = useAnimate((dt) => {
    clock.current += dt;
    if (mode === "tone") setTau((v) => v + dt / 4);
    else setFs(Math.round(10 * B * (2 + Math.sin((2 * Math.PI * clock.current) / 10))) / 10);
  });
  const band = mode === "tone" ? f : B;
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

  return (
    <ViewLayout
      help={HELP.sampling}
      formula={
        <>
          <Tex block tex={`x_s(t) = \\sum_n x(nT_s)\\,\\delta(t - nT_s) \\;\\Longleftrightarrow\\; X_s(f) = f_s \\sum_k X(f - k f_s)`} />
          <div className="ss-formula-row">
            <Tex tex={`f_s = ${texNum(fs)}\\ \\text{Hz},\\ T_s = ${texNum(1 / fs)}\\ \\text{s}`} />
            <Tex tex={`f_s ${nyquistOk ? "\\ge" : "<"} 2${mode === "tone" ? "f" : "B"} = ${texNum(2 * band)}\\ \\text{Hz}`} />
            {mode === "tone" ? <Tex tex={`f_{\\text{alias}} = |f - f_s\\,\\mathrm{round}(f/f_s)| = ${texNum(aliasHz)}\\ \\text{Hz}`} /> : null}
            {recon === "zoh" ? <Tex tex={`H_{\\text{ZOH}}(f) = T_s\\,\\mathrm{sinc}(f/f_s)\\,e^{-j\\pi f T_s}`} /> : null}
            {recon === "foh" ? <Tex tex={`H_{\\text{FOH}}(f) = T_s\\,\\mathrm{sinc}^2(f/f_s)`} /> : null}
          </div>
        </>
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
          <div className="ss-segment" role="radiogroup" aria-label="Signal">
            {[
              ["tone", "Tone"],
              ["pulse", "Band-limited pulse"],
            ].map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={mode === id} className={mode === id ? "is-active" : ""} onClick={() => setMode(id)}>
                {label}
              </button>
            ))}
          </div>
          {mode === "tone" ? (
            <FreqSlider label="Tone frequency f" value={f} min={0.2} max={20} step={0.1} positive onChange={setF} />
          ) : (
            <FreqSlider label="Bandwidth B" value={B} min={0.2} max={10} step={0.1} positive onChange={setB} />
          )}
          <FreqSlider label="Sampling rate fₛ" value={fs} min={0.5} max={40} step={0.1} positive onChange={setFs} />
          <div className="ss-row">
            <button type="button" className="ss-button" onClick={() => setFs(Number((2 * band).toFixed(2)))}>
              Set fₛ = 2·{mode === "tone" ? "f" : "B"}
            </button>
            <button type="button" className="ss-button" onClick={() => setFs(Number((5 * band).toFixed(2)))}>
              Oversample ×5
            </button>
          </div>
          <Select label="Reconstruction" value={recon} options={RECON} onChange={setRecon} />
          <Toggle label="Anti-aliasing filter before sampling (ideal low-pass at fₛ/2)" checked={antiAlias} onChange={setAntiAlias} />
        </>
      }
      readouts={[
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
      {mode === "tone" ? (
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
