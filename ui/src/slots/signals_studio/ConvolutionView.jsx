import { useEffect, useMemo, useRef, useState } from "react";
import { useShared } from "./shared.jsx";
import { impulseArrows, linspace, makeSignal, signalImpulses } from "../../studio-engine/signals/library.js";
import { convCT, convDT, convGrids, impulseTerms, overlapAt, trapz } from "../../studio-engine/signals/convolve.js";
import { Plot, fmt } from "./Plot.jsx";
import { QUAD_SHAPES, Select, SignalPicker, Slider, Tex, ViewLayout, quadSig, signalTex, texNum, useAnimate, wrap } from "./parts.jsx";
import { HELP } from "./help.js";

// ponytail: steps and ramps never end, so their convolution is cut where support() stops drawing them.

export function ConvolutionView() {
  const [mode, setMode] = useShared("mode", "ct");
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

function Continuous({ mode, setMode }) {
  const [xs, setX] = useShared("x", X_INIT);
  const [hs, setH] = useShared("h", H_INIT);
  const [tRaw, setT0] = useShared("t", 0.5);
  // The window follows the signals, so any width or shift a student types stays in view.
  const { view: VIEW, taus: TAUS, ts: TS, coarse } = useMemo(() => convGrids(xs, hs), [xs, hs]);
  const t0 = Math.min(VIEW[1], Math.max(VIEW[0], tRaw));
  // Start: h slides across the whole view every 6 s, then starts again.
  useAnimate((dt) => setT0((t) => wrap(Math.min(VIEW[1], Math.max(VIEW[0], t)) + (dt * (VIEW[1] - VIEW[0])) / 6, VIEW[0], VIEW[1])));

  const x = useMemo(() => makeSignal(xs.shape, xs), [xs]);
  const h = useMemo(() => makeSignal(hs.shape, hs), [hs]);
  // Impulses typed as delta(t − t₀) are convolved exactly: x(t) * δ(t − t₀) = x(t − t₀).
  const xi = useMemo(() => signalImpulses(xs.shape, xs), [xs]);
  const hi = useMemo(() => signalImpulses(hs.shape, hs), [hs]);
  const { terms, impulses: yi } = useMemo(() => impulseTerms(x, h, xi, hi), [x, h, xi, hi]);
  const y = useMemo(() => convCT(x, h, TS, TAUS).map((v, i) => v + terms(TS[i])), [x, h, TS, TAUS, terms]);
  const { area: overlap } = useMemo(() => overlapAt(x, h, t0, TAUS), [x, h, t0, TAUS]);
  const area = overlap + terms(t0);
  const hasImpulses = xi.length > 0 || hi.length > 0;
  // Plot on a light grid; the fine τ grid above is only for the integral.
  const PT = useMemo(() => linspace(VIEW[0], VIEW[1], 1201), [VIEW]);
  const areas = useMemo(
    () => [trapz(TAUS, TAUS.map(x)) + xi.reduce((s, p) => s + p.w, 0), trapz(TAUS, TAUS.map(h)) + hi.reduce((s, p) => s + p.w, 0)],
    [x, h, TAUS, xi, hi],
  );
  const arrowSpan = { lo: VIEW[0], hi: VIEW[1], xSpan: VIEW[1] - VIEW[0], ySpan: Math.max(1, ...[...xi, ...hi, ...yi].map((p) => Math.abs(p.w))) };
  const flipped = hi.map((p) => ({ t: t0 - p.t, w: p.w }));

  const top = [
    { id: "x", label: "x(τ)", style: "primary", points: PT.map((t) => [t, x(t)]) },
    { id: "h", label: `h(${fmt(t0, 2)} − τ)`, style: "secondary", points: PT.map((t) => [t, h(t0 - t)]) },
    { id: "p", label: "x(τ)·h(t − τ)", style: "positive", kind: "area", points: PT.map((t) => [t, x(t) * h(t0 - t)]) },
    ...(xi.length ? [{ id: "xi", label: "δ in x (area)", style: "primary", width: 2, points: impulseArrows(xi, arrowSpan) }] : []),
    ...(hi.length ? [{ id: "hi", label: "δ in h (area)", style: "secondary", width: 2, points: impulseArrows(flipped, arrowSpan) }] : []),
  ];
  const done = TS.map((t, i) => [t, y[i]]).filter(([t]) => t <= t0);
  const bottom = [
    { id: "all", label: "y(t)", style: "muted", points: TS.map((t, i) => [t, y[i]]) },
    { id: "done", style: "primary", points: done },
    { id: "now", style: "primary", kind: "dots", points: [[t0, area]], r: 4 },
    ...(yi.length ? [{ id: "yi", label: "δ in y (area)", style: "primary", width: 2, points: impulseArrows(yi, arrowSpan) }] : []),
  ];

  return (
    <ViewLayout
      help={HELP.convolution}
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
      note={
        coarse
          ? "One signal is much narrower than the span of the other, so the integration grid is coarse here and y(t) is approximate. Bring the widths closer together for an accurate curve."
          : "Press Start or drag either plot to slide h. The shaded area at each instant is y(t) at that instant."
      }
      inspector={
        <>
          <ModeSwitch mode={mode} setMode={setMode} />
          <Select
            label="Course example"
            value=""
            options={[["", "Choose an example…"], ...Object.entries(EXAMPLES).map(([id, e]) => [id, e.label])]}
            onChange={(id) => {
              const e = EXAMPLES[id];
              if (!e) return;
              setX(e.x);
              setH(e.h);
              setT0(e.t);
            }}
          />
          <Slider label="Time t" value={t0} min={VIEW[0]} max={VIEW[1]} lo={VIEW[0]} hi={VIEW[1]} step={10 ** Math.floor(Math.log10((VIEW[1] - VIEW[0]) / 500))} unit="s" onChange={setT0} />
          <SignalPicker title="Input x(t)" value={xs} onChange={setX} params impulses />
          <SignalPicker title="Impulse response h(t)" value={hs} onChange={setH} params impulses />
        </>
      }
      readouts={[
        { id: "t", label: "t", value: t0, unit: "s", reason: "Cursor position." },
        QUAD_SHAPES.includes(xs.shape) && QUAD_SHAPES.includes(hs.shape)
          ? { id: "y", label: "y(t)", value: area, solver: "ct_convolution_at", params: { x: quadSig(xs), h: quadSig(hs), t_eval: t0 }, rel_tol: 5e-3 }
          : {
              id: "y",
              label: "y(t)",
              value: area,
              reason: `Trapezoid integral over the shaded product. Only rect, tri, gaussian and exp pairs have a solver check.${hasImpulses ? " Impulses are convolved exactly: x(t) * δ(t − t₀) = x(t − t₀)." : ""}${coarse ? " The integration grid is coarse for these widths, so this is approximate." : ""}`,
            },
        { id: "ax", label: "∫x · ∫h", value: areas[0] * areas[1], reason: `Area property: ∫y = ∫x·∫h (window-limited).${hasImpulses ? " Impulse areas count." : ""}` },
        {
          id: "ay",
          label: "∫y",
          value: trapz(TS, y) + yi.filter((p) => p.t >= VIEW[0] && p.t <= VIEW[1]).reduce((s, p) => s + p.w, 0),
          reason: `Trapezoid over the plotted window.${yi.length ? ` Plus the area of ${yi.length} impulse${yi.length !== 1 ? "s" : ""} in y; y(t) itself is the part without them.` : ""}`,
        },
      ]}
    >
      <Plot series={top} xDomain={VIEW} xLabel="τ (s)" onDragX={setT0} markers={[{ x: t0, label: "t" }]} ariaLabel="x of tau and the flipped, shifted h" />
      <Plot series={bottom} xDomain={VIEW} xLabel="t (s)" yLabel="y(t)" onDragX={setT0} markers={[{ x: t0 }]} ariaLabel="Output y of t" />
    </ViewLayout>
  );
}

// Initial values; they match DEFAULTS in src/electrical_engineer/signals_studio/schema.py.
const X_INIT = { shape: "rect", amp: 1, width: 1, shift: 0, reverse: false, expr: "exp(-2t)*u(t)" };
const H_INIT = { shape: "exp", amp: 1, width: 1, shift: 0, reverse: false, expr: "exp(-2t)*u(t)" };
const typed = (expr) => ({ shape: "custom", amp: 1, width: 1, shift: 0, reverse: false, expr });

// Worked examples; the MCP tool signals_studio_load_example offers the same ones.
const EXAMPLES = {
  exp_t_conv_exp_2t: { label: "e^(−t)u(t) * e^(−2t)u(t)", x: typed("exp(-t)*u(t)"), h: typed("exp(-2t)*u(t)"), t: 1 },
  rect_conv_rect: { label: "rect(t) * rect(t) = Λ(t)", x: { ...X_INIT }, h: { ...X_INIT }, t: 0 },
  rect_conv_delta_shift: { label: "rect(t) * δ(t − 1): a shifted copy", x: { ...X_INIT }, h: typed("delta(t-1)"), t: 1 },
};
const X_VALUES_INIT = [1, 2, 3];
const H_VALUES_INIT = [1, 1, 1];

/**
 * A text box for a shared number list: typing updates the list whenever the text parses, and a
 * list changed elsewhere (by an agent) rewrites the text.
 */
function useSeqText(values, setValues) {
  const [text, setText] = useState(values.join(", "));
  useEffect(() => {
    if (parseSeq(text).join() !== values.join()) setText(values.join(", "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);
  const onText = (t) => {
    setText(t);
    const seq = parseSeq(t);
    if (seq.length) setValues(seq);
  };
  return [text, onText];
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
  const [x, setXVals] = useShared("x_values", X_VALUES_INIT);
  const [h, setHVals] = useShared("h_values", H_VALUES_INIT);
  const [xText, setXText] = useSeqText(x, setXVals);
  const [hText, setHText] = useSeqText(h, setHVals);
  const [x0, setX0] = useShared("x_start", 0);
  const [h0, setH0] = useShared("h_start", 0);
  const { y, start } = convDT(x, h, x0, h0);
  const yEnd = start + Math.max(0, y.length - 1);
  const lo = Math.min(x0, h0, start) - 2;
  const hi = Math.max(x0 + x.length, h0 + h.length, yEnd) + 2;
  const [n0, setN0Raw] = useShared("n", 1);
  const n = Math.min(hi, Math.max(lo, n0));
  const setN0 = (v) => setN0Raw(Math.round(v));
  // Start: step n by one every 0.7 s, wrapping back to the left edge.
  const held = useRef(0);
  useAnimate((dt) => {
    held.current += dt;
    if (held.current < 0.7) return;
    held.current = 0;
    setN0Raw((v) => (Math.min(hi, Math.max(lo, v)) >= hi ? lo : Math.min(hi, Math.max(lo, v)) + 1));
  });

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
      help={HELP.convolution_dt}
      formula={
        <>
          <Tex block tex={`y[n] = \\sum_{k=-\\infty}^{\\infty} x[k]\\,h[n-k]`} />
          <div className="ss-formula-row">
            <Tex tex={`y[${n}] = ${sumTex}`} />
          </div>
        </>
      }
      note="Press Start or drag either plot to move n. Each overlapping pair of stems adds its product to y[n]."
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
