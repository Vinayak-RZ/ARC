import { useEffect, useMemo, useRef, useState } from "react";
import { makeSignal, linspace } from "../../studio-engine/signals/library.js";
import { convCT, convDT, overlapAt, trapz } from "../../studio-engine/signals/convolve.js";
import { Plot, fmt } from "./Plot.jsx";
import { SignalPicker, Slider, Tex, ViewLayout, signalTex, texNum } from "./parts.jsx";

const VIEW = [-3, 6];
// ponytail: integrate over a fixed window wider than the view; steps and ramps are cut at its edges.
// 5 ms spacing keeps the trapezoid error at a jump near 1e-3.
const TAUS = linspace(-6, 9, 3001);
const TS = linspace(VIEW[0], VIEW[1], 241);

export function ConvolutionView() {
  const [mode, setMode] = useState("ct");
  return mode === "ct" ? <Continuous mode={mode} setMode={setMode} /> : <Discrete mode={mode} setMode={setMode} />;
}

function ModeSwitch({ mode, setMode }) {
  return (
    <div className="ss-segment" role="radiogroup" aria-label="Time">
      {[
        ["ct", "Continuous"],
        ["dt", "Discrete"],
      ].map(([id, label]) => (
        <button key={id} type="button" role="radio" aria-checked={mode === id} className={mode === id ? "is-active" : ""} onClick={() => setMode(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function usePlayer(setValue, from, to, seconds = 6) {
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);
  useEffect(() => {
    if (!playing) return undefined;
    let start;
    const tick = (now) => {
      start ??= now;
      const k = (now - start) / (seconds * 1000);
      if (k >= 1) {
        setValue(to);
        setPlaying(false);
        return;
      }
      setValue(from + k * (to - from));
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, from, to, seconds, setValue]);
  return [playing, setPlaying];
}

function Continuous({ mode, setMode }) {
  const [xs, setX] = useState({ shape: "rect", amp: 1, width: 1, shift: 0, reverse: false });
  const [hs, setH] = useState({ shape: "exp", amp: 1, width: 1, shift: 0, reverse: false });
  const [t0, setT0] = useState(0.5);
  const [playing, setPlaying] = usePlayer(setT0, VIEW[0], VIEW[1]);

  const x = useMemo(() => makeSignal(xs.shape, xs), [xs]);
  const h = useMemo(() => makeSignal(hs.shape, hs), [hs]);
  const y = useMemo(() => convCT(x, h, TS, TAUS), [x, h]);
  const { product, area } = useMemo(() => overlapAt(x, h, t0, TAUS), [x, h, t0]);
  const areas = useMemo(() => [trapz(TAUS, TAUS.map(x)), trapz(TAUS, TAUS.map(h))], [x, h]);

  const inView = (pts) => pts.filter(([t]) => t >= VIEW[0] && t <= VIEW[1]);
  const top = [
    { id: "x", label: "x(τ)", style: "primary", points: inView(TAUS.map((t) => [t, x(t)])) },
    { id: "h", label: `h(${fmt(t0, 2)} − τ)`, style: "secondary", points: inView(TAUS.map((t) => [t, h(t0 - t)])) },
    { id: "p", label: "x(τ)·h(t − τ)", style: "positive", kind: "area", points: inView(TAUS.map((t, i) => [t, product[i]])) },
  ];
  const done = TS.map((t, i) => [t, y[i]]).filter(([t]) => t <= t0);
  const bottom = [
    { id: "all", label: "y(t)", style: "muted", points: TS.map((t, i) => [t, y[i]]) },
    { id: "done", style: "primary", points: done },
    { id: "now", style: "primary", kind: "dots", points: [[t0, area]], r: 4 },
  ];

  return (
    <ViewLayout
      formula={
        <>
          <Tex block tex={`y(t) = (x * h)(t) = \\int_{-\\infty}^{\\infty} x(\\tau)\\,h(t-\\tau)\\,d\\tau`} />
          <div className="ss-formula-row">
            <Tex tex={signalTex(xs, "x(t)")} />
            <Tex tex={signalTex(hs, "h(t)")} />
            <Tex tex={`y(${texNum(t0, 3)}) \\approx ${texNum(area, 4)}`} />
          </div>
        </>
      }
      note="Drag either plot to slide h. The shaded area at each instant is y(t) at that instant."
      inspector={
        <>
          <ModeSwitch mode={mode} setMode={setMode} />
          <div className="ss-row">
            <button type="button" className="ss-button" onClick={() => setPlaying((p) => !p)}>
              {playing ? "Pause" : "Play slide"}
            </button>
          </div>
          <Slider label="Time t" value={t0} min={VIEW[0]} max={VIEW[1]} step={0.01} unit="s" onChange={setT0} />
          <SignalPicker title="Input x(t)" value={xs} onChange={setX} />
          <SignalPicker title="Impulse response h(t)" value={hs} onChange={setH} />
        </>
      }
      readouts={[
        { id: "t", label: "t", value: t0, unit: "s", reason: "Cursor position." },
        { id: "y", label: "y(t)", value: area, reason: "Trapezoid integral over the shaded product. No solver covers continuous convolution." },
        { id: "ax", label: "∫x · ∫h", value: areas[0] * areas[1], reason: "Area property: ∫y = ∫x·∫h (window-limited)." },
        { id: "ay", label: "∫y", value: trapz(TS, y), reason: "Trapezoid over the plotted window." },
      ]}
    >
      <Plot series={top} xDomain={VIEW} xLabel="τ (s)" onDragX={setT0} markers={[{ x: t0, label: "t" }]} ariaLabel="x of tau and the flipped, shifted h" />
      <Plot series={bottom} xDomain={VIEW} xLabel="t (s)" yLabel="y(t)" onDragX={setT0} markers={[{ x: t0 }]} ariaLabel="Output y of t" />
    </ViewLayout>
  );
}

function parseSeq(text) {
  return text
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map(Number)
    .filter(Number.isFinite)
    .slice(0, 32);
}

function Discrete({ mode, setMode }) {
  const [xText, setXText] = useState("1, 2, 3");
  const [hText, setHText] = useState("1, 1, 1");
  const [x0, setX0] = useState(0);
  const [h0, setH0] = useState(0);
  const x = parseSeq(xText);
  const h = parseSeq(hText);
  const { y, start } = convDT(x, h, x0, h0);
  const yEnd = start + Math.max(0, y.length - 1);
  const lo = Math.min(x0, h0, start) - 2;
  const hi = Math.max(x0 + x.length, h0 + h.length, yEnd) + 2;
  const [n0, setN0Raw] = useState(start + 1);
  const n = Math.min(hi, Math.max(lo, n0));
  const setN0 = (v) => setN0Raw(Math.round(v));

  const xAt = (k) => (k >= x0 && k < x0 + x.length ? x[k - x0] : 0);
  const hAt = (k) => (k >= h0 && k < h0 + h.length ? h[k - h0] : 0);
  const ks = [];
  for (let k = lo; k <= hi; k += 1) ks.push(k);
  const terms = ks.filter((k) => xAt(k) !== 0 && hAt(n - k) !== 0);
  const yn = terms.reduce((s, k) => s + xAt(k) * hAt(n - k), 0);

  const top = [
    { id: "x", label: "x[k]", style: "primary", kind: "stem", points: ks.map((k) => [k, xAt(k)]) },
    { id: "h", label: `h[${n} − k]`, style: "secondary", kind: "stem", hollow: true, points: ks.map((k) => [k + 0.12, hAt(n - k)]) },
  ];
  const bottom = [
    { id: "y", label: "y[n]", style: "muted", kind: "stem", points: y.map((v, i) => [start + i, v]) },
    { id: "now", style: "primary", kind: "stem", points: [[n, yn]], r: 4.5 },
  ];
  const sumTex = terms.length
    ? `${terms.map((k) => `${texNum(xAt(k))}\\cdot${texNum(hAt(n - k))}`).join(" + ")} = ${texNum(yn, 4)}`
    : "0";

  return (
    <ViewLayout
      formula={
        <>
          <Tex block tex={`y[n] = \\sum_{k=-\\infty}^{\\infty} x[k]\\,h[n-k]`} />
          <div className="ss-formula-row">
            <Tex tex={`y[${n}] = ${sumTex}`} />
          </div>
        </>
      }
      note="Drag either plot to move n. Each overlapping pair of stems adds its product to y[n]."
      inspector={
        <>
          <ModeSwitch mode={mode} setMode={setMode} />
          <Slider label="Output index n" value={n} min={lo} max={hi} step={1} onChange={setN0} />
          <fieldset className="ss-group">
            <legend>Sequences</legend>
            <label className="ss-field">
              <span className="ss-field-head">x[k] values</span>
              <input value={xText} aria-label="x values" onChange={(e) => setXText(e.target.value)} />
            </label>
            <Slider label="x starts at k =" value={x0} min={-5} max={5} step={1} onChange={setX0} />
            <label className="ss-field">
              <span className="ss-field-head">h[k] values</span>
              <input value={hText} aria-label="h values" onChange={(e) => setHText(e.target.value)} />
            </label>
            <Slider label="h starts at k =" value={h0} min={-5} max={5} step={1} onChange={setH0} />
          </fieldset>
        </>
      }
      readouts={[
        { id: "yn", label: `y[${n}]`, value: yn, reason: "Shown for the cursor; the full sequence is checked." },
        {
          id: "yseq",
          label: `y[${start}…${yEnd}]`,
          value: y,
          text: y.map((v) => fmt(v)).join(", "),
          solver: "dt_convolution",
          key: "y",
          params: { x, h, x_start: x0, h_start: h0 },
        },
        { id: "ysum", label: "Σ y", value: y.reduce((s, v) => s + v, 0), solver: "dt_convolution", params: { x, h } },
      ]}
    >
      <Plot series={top} xDomain={[lo - 0.5, hi + 0.5]} xLabel="k" onDragX={setN0} markers={[{ x: n, label: "n" }]} ariaLabel="x of k and flipped h" />
      <Plot series={bottom} xDomain={[lo - 0.5, hi + 0.5]} xLabel="n" yLabel="y[n]" onDragX={setN0} markers={[{ x: n }]} ariaLabel="Output sequence" />
    </ViewLayout>
  );
}
