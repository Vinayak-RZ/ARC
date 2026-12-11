import { useMemo, useRef, useState } from "react";
import { useShared } from "./shared.jsx";
import { linspace, sinc } from "../../studio-engine/signals/library.js";
import { aliasOf, sample } from "../../studio-engine/signals/fourier.js";
import { Plot, fmt } from "./Plot.jsx";
import { Select, Slider, Tex, ViewLayout, texNum, useAnimate } from "./parts.jsx";

const KS = [-3, -2, -1, 0, 1, 2, 3];

// The Module 4 example: x(t) = sinc²(5t) has bandwidth 5 Hz, so the Nyquist rate is 10 Hz.
const EXAMPLES = {
  m4nyq: { label: "sinc²(5t) at the Nyquist rate, 10 Hz", mode: "pulse", B: 5, fs: 10 },
  m4under: { label: "sinc²(5t) undersampled at 5 Hz", mode: "pulse", B: 5, fs: 5 },
  m4over: { label: "sinc²(5t) oversampled at 20 Hz", mode: "pulse", B: 5, fs: 20 },
};

export function SamplingView() {
  const [mode, setMode] = useShared("mode", "tone");
  const [f, setF] = useShared("f", 3);
  const [B, setB] = useShared("B", 2);
  const [fs, setFs] = useShared("fs", 4);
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

  return (
    <ViewLayout
      formula={
        <>
          <Tex block tex={`x_s(t) = \\sum_n x(nT_s)\\,\\delta(t - nT_s) \\;\\Longleftrightarrow\\; X_s(f) = f_s \\sum_k X(f - k f_s)`} />
          <div className="ss-formula-row">
            <Tex tex={`f_s = ${texNum(fs)}\\ \\text{Hz},\\ T_s = ${texNum(1 / fs)}\\ \\text{s}`} />
            <Tex tex={`f_s ${nyquistOk ? "\\ge" : "<"} 2${mode === "tone" ? "f" : "B"} = ${texNum(2 * band)}\\ \\text{Hz}`} />
            {mode === "tone" ? <Tex tex={`f_{\\text{alias}} = |f - f_s\\,\\mathrm{round}(f/f_s)| = ${texNum(aliasHz)}\\ \\text{Hz}`} /> : null}
          </div>
        </>
      }
      note={
        nyquistOk
          ? "The copies of the spectrum don't overlap, so an ideal low-pass at fs/2 gets the original back."
          : mode === "tone"
            ? `Undersampled: the samples fit a ${fmt(aliasHz)} Hz cosine just as well as the ${fmt(f)} Hz one, and reconstruction returns the alias.`
            : "Undersampled: neighbouring copies overlap inside ±fs/2, and that folded energy can't be removed."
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
              setMode(e.mode);
              setB(e.B);
              setFs(e.fs);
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
            <Slider label="Tone frequency f" value={f} min={0.2} max={20} step={0.1} unit="Hz" positive onChange={setF} />
          ) : (
            <Slider label="Bandwidth B" value={B} min={0.2} max={10} step={0.1} unit="Hz" positive onChange={setB} />
          )}
          <Slider label="Sampling rate fₛ" value={fs} min={0.5} max={40} step={0.1} unit="Hz" positive onChange={setFs} />
          <div className="ss-row">
            <button type="button" className="ss-button" onClick={() => setFs(Number((2 * band).toFixed(2)))}>
              Set fₛ = 2·{mode === "tone" ? "f" : "B"}
            </button>
            <button type="button" className="ss-button" onClick={() => setFs(Number((5 * band).toFixed(2)))}>
              Oversample ×5
            </button>
          </div>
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
      ]}
    >
      {mode === "tone" ? <Tone f={f} fs={fs} aliasHz={aliasHz} nyquistOk={nyquistOk} t0={tau} slow={running} /> : <Pulse B={B} fs={fs} nyquistOk={nyquistOk} />}
    </ViewLayout>
  );
}

function Tone({ f, fs, aliasHz, nyquistOk, t0, slow }) {
  const T = Math.min(4, Math.max(0.5, 3 / Math.min(f, aliasHz > 1e-6 ? aliasHz : f)));
  const ts = linspace(t0, t0 + T, 1201);
  const x = (t) => Math.cos(2 * Math.PI * f * t);
  const { ts: tn, xs } = sample(x, fs, t0, t0 + T);
  const fMax = Math.max(1.6 * f, 2.5 * fs);
  const lines = KS.flatMap((k) => [f + k * fs, -f + k * fs].map((c) => [c, k === 0 ? 0.5 : 0.5]));
  return (
    <>
      <Plot
        xLabel={slow ? "t (s), ¼ speed" : "t (s)"}
        xDomain={[t0, t0 + T]}
        yDomain={[-1.2, 1.2]}
        series={[
          { id: "x", label: `x(t) = cos 2π·${fmt(f)}t`, style: "muted", points: ts.map((t) => [t, x(t)]) },
          { id: "r", label: `reconstructed: ${fmt(aliasHz)} Hz`, style: nyquistOk ? "primary" : "secondary", points: ts.map((t) => [t, Math.cos(2 * Math.PI * aliasHz * t)]) },
          { id: "s", label: "samples", style: "primary", kind: "stem", points: tn.map((t, i) => [t, xs[i]]) },
        ]}
        ariaLabel="Tone, its samples and the reconstruction"
      />
      <Plot
        height={170}
        xLabel="f (Hz)"
        xDomain={[-fMax, fMax]}
        yDomain={[0, 0.7]}
        bands={[{ from: -fs / 2, to: fs / 2, style: "primary" }]}
        markers={[
          { x: aliasHz, label: "alias", style: nyquistOk ? "primary" : "down" },
          { x: -aliasHz, style: nyquistOk ? "primary" : "down" },
        ]}
        series={[
          { id: "copies", label: "copies at f + k·fₛ", style: "muted", kind: "stem", hollow: true, points: lines.filter(([c]) => Math.abs(c) <= fMax) },
          { id: "orig", label: "±f", style: "primary", kind: "stem", points: [[f, 0.5], [-f, 0.5]] },
        ]}
        ariaLabel="Spectrum with copies and the Nyquist band"
      />
    </>
  );
}

function Pulse({ B, fs, nyquistOk }) {
  // x(t) = sinc²(Bt) has a triangular spectrum (1/B)·Λ(f/B) that ends exactly at ±B.
  const x = (t) => sinc(B * t) ** 2;
  const T = 4 / B;
  const ts = useMemo(() => linspace(-T, T, 801), [T]);
  const recon = useMemo(() => {
    const n0 = Math.floor(-12 * fs);
    const n1 = Math.ceil(12 * fs);
    const ns = [];
    for (let n = n0; n <= n1; n += 1) ns.push([n, x(n / fs)]);
    // Ideal low-pass at fs/2 = Whittaker–Shannon interpolation.
    return ts.map((t) => ns.reduce((s, [n, v]) => s + v * sinc(fs * t - n), 0));
  }, [ts, fs, B]);
  const { ts: tn, xs } = sample(x, fs, -T, T);
  const fMax = Math.max(2 * B, 1.6 * fs);
  const fs_ = linspace(-fMax, fMax, 1201);
  const tri = (v) => Math.max(0, 1 - Math.abs(v) / B);
  const copies = KS.filter((k) => k !== 0).map((k) => ({
    id: `k${k}`,
    style: "muted",
    points: fs_.map((v) => [v, tri(v - k * fs)]),
  }));
  copies[0].label = "copies X(f − k·fₛ)";
  const total = fs_.map((v) => [v, KS.reduce((s, k) => s + tri(v - k * fs), 0)]);
  const err = Math.max(...recon.map((r, i) => Math.abs(r - x(ts[i]))));

  return (
    <>
      <Plot
        xLabel="t (s)"
        xDomain={[-T, T]}
        series={[
          { id: "x", label: "x(t) = sinc²(Bt)", style: "muted", points: ts.map((t) => [t, x(t)]) },
          { id: "r", label: `ideal reconstruction (max error ${fmt(err, 2)})`, style: nyquistOk ? "primary" : "secondary", points: ts.map((t, i) => [t, recon[i]]) },
          { id: "s", label: "samples", style: "primary", kind: "stem", points: tn.map((t, i) => [t, xs[i]]) },
        ]}
        ariaLabel="Pulse, its samples and the reconstruction"
      />
      <Plot
        height={170}
        xLabel="f (Hz)"
        yLabel="B·Xₛ(f)/fₛ"
        xDomain={[-fMax, fMax]}
        bands={[{ from: -fs / 2, to: fs / 2, style: nyquistOk ? "primary" : "warn" }]}
        series={[
          ...copies,
          { id: "orig", label: "X(f)", style: "primary", points: fs_.map((v) => [v, tri(v)]) },
          { id: "sum", label: "sampled spectrum", style: "secondary", points: total },
        ]}
        ariaLabel="Spectrum copies and their sum"
      />
    </>
  );
}
