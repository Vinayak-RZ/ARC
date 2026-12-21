import { useMemo, useRef } from "react";
import { useShared } from "./shared.jsx";
import { linspace } from "../../studio-engine/signals/library.js";
import { idealGain, idealImpulse, practicalFilter } from "../../studio-engine/signals/filters.js";
import { Plot, fmt } from "./Plot.jsx";
import { FreqSlider, Select, Slider, Tex, ViewLayout, texNum, useAnimate, useFreq } from "./parts.jsx";
import { HELP } from "./help.js";

const TYPES = [
  ["lowpass", "Low-pass"],
  ["highpass", "High-pass"],
  ["bandpass", "Band-pass"],
];

// Worked cases; the MCP tool signals_studio_load_example offers the same ones.
const EXAMPLES = {
  ideal_lowpass: { label: "Ideal low-pass: h(t) starts before t = 0", set: { type: "lowpass", W: 1, delay: 0, length: 8, taper: "rect" } },
  truncated_causal: { label: "Truncated and delayed by L/2: causal", set: { type: "lowpass", W: 1, delay: 4, length: 8, taper: "rect" } },
  hamming: { label: "Hamming window: less ripple", set: { type: "lowpass", W: 1, delay: 4, length: 8, taper: "hamming" } },
};

const IDEAL_TEX = {
  lowpass: "H(f) = \\mathrm{rect}\\!\\left(\\tfrac{f}{2W}\\right)e^{-j2\\pi f t_d} \\;\\Longleftrightarrow\\; h(t) = 2W\\,\\mathrm{sinc}\\big(2W(t-t_d)\\big)",
  highpass: "H(f) = \\big[1 - \\mathrm{rect}\\!\\left(\\tfrac{f}{2W}\\right)\\big]e^{-j2\\pi f t_d} \\;\\Longleftrightarrow\\; h(t) = \\delta(t-t_d) - 2W\\,\\mathrm{sinc}\\big(2W(t-t_d)\\big)",
  bandpass: "h(t) = 4W\\,\\mathrm{sinc}\\big(2W(t-t_d)\\big)\\cos\\big(2\\pi f_0 (t-t_d)\\big)\\quad(\\text{passband } f_0 \\pm W)",
};

export function FiltersView() {
  const [type, setType] = useShared("type", "lowpass");
  const [W, setW] = useShared("W", 1);
  const [f0, setF0] = useShared("f0", 3);
  const [delay, setDelay] = useShared("delay", 0);
  const [L, setL] = useShared("length", 8);
  const [taper, setTaper] = useShared("taper", "rect");
  const setters = { type: setType, W: setW, f0: setF0, delay: setDelay, length: setL, taper: setTaper };
  const { k, axis } = useFreq();
  // Start: slide the delay from 0 to L/2 and back, so the window walks out of t < 0.
  const clock = useRef(0);
  useAnimate((dt) => {
    clock.current += dt;
    setDelay(Math.round(100 * (L / 4) * (1 - Math.cos((2 * Math.PI * clock.current) / 8))) / 100);
  });

  const fBand = type === "bandpass" ? f0 + W : W;
  const p = useMemo(() => practicalFilter({ type, W, f0, td: delay, L, taper }), [type, W, f0, delay, L, taper]);
  const ideal = useMemo(() => idealImpulse(type, W, f0, delay), [type, W, f0, delay]);
  const view = [Math.min(-0.15 * L, delay - L), Math.max(delay + L, 0.15 * L)];
  const ts = useMemo(() => linspace(view[0], view[1], 1601), [view[0], view[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const fMax = 2.5 * fBand;
  const fs = useMemo(() => linspace(0, fMax, 801), [fMax]);
  const gain = useMemo(() => fs.map((v) => Math.hypot(...p.H(v))), [fs, p]);

  // Pass band and stop band, leaving out a transition of 2/L around each edge (the main lobe of the window).
  const edge = 2 / L;
  const inPass = (v) => (type === "lowpass" ? v < W - edge : type === "highpass" ? v > W + edge : Math.abs(v - f0) < W - edge);
  const inStop = (v) => (type === "lowpass" ? v > W + edge : type === "highpass" ? v < W - edge : Math.abs(v - f0) > W + edge);
  const ripple = Math.max(0, ...fs.map((v, i) => (inPass(v) ? Math.abs(gain[i] - 1) : 0)));
  const stop = Math.max(0, ...fs.map((v, i) => (inStop(v) ? gain[i] : 0)));
  const causal = delay - L / 2 >= -1e-9;

  const checkParams = { kind: type, W, f0, delay, length: L, taper };

  return (
    <ViewLayout
      help={HELP.filters}
      formula={
        <>
          <Tex block tex={IDEAL_TEX[type]} />
          <div className="ss-formula-row">
            <Tex tex={`\\hat h(t) = h(t)\\,w(t),\\ \\ w = ${taper === "hamming" ? "0.54 + 0.46\\cos\\frac{2\\pi(t-t_d)}{L}" : "1"}\\ \\text{for } |t - t_d| \\le \\tfrac{L}{2} = ${texNum(L / 2)}\\ \\text{s}`} />
            <Tex tex={`\\text{causal} \\iff t_d \\ge \\tfrac{L}{2}:\\ ${texNum(delay)} ${causal ? "\\ge" : "<"} ${texNum(L / 2)}`} />
          </div>
        </>
      }
      note={
        causal
          ? `Delayed by at least L/2, the truncated h(t) is zero for t < 0, so it can be built. The cost: a delay of ${fmt(delay)} s, and ${taper === "rect" ? "ripple near the band edge from the hard cut (Gibbs)" : "a wider transition band, traded for much less ripple"}.`
          : "The ideal filter's h(t) starts before t = 0: it would respond before the impulse arrives, so no real system can be the ideal filter. Delay it by L/2 to make the truncated one causal."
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
          <Select label="Filter" value={type} options={TYPES} onChange={setType} />
          <FreqSlider label={type === "bandpass" ? "Half-width W" : "Cutoff W"} value={W} min={0.1} max={10} step={0.05} positive onChange={setW} />
          {type === "bandpass" ? <FreqSlider label="Centre f₀" value={f0} min={0.5} max={20} step={0.1} positive onChange={setF0} /> : null}
          <fieldset className="ss-group">
            <legend>Make it practical</legend>
            <Slider label="Window length L" value={L} min={0.5} max={20} step={0.1} unit="s" positive onChange={setL} />
            <Slider label="Delay t_d" value={delay} min={-2} max={10} step={0.05} unit="s" onChange={setDelay} />
            <button type="button" className="ss-button" onClick={() => setDelay(L / 2)}>
              Make causal: t_d = L/2
            </button>
            <Select
              label="Window"
              value={taper}
              options={[
                ["rect", "Rectangular (plain cut)"],
                ["hamming", "Hamming (smooth)"],
              ]}
              onChange={setTaper}
            />
          </fieldset>
        </>
      }
      readouts={[
        { id: "causal", label: "Causal", value: causal, solver: "windowed_filter_response", key: "causal", params: checkParams },
        { id: "need", label: "Delay needed", value: L / 2, unit: "s", reason: "Half the window length." },
        { id: "ripple", label: "Passband ripple", value: ripple, solver: "windowed_filter_response", params: checkParams, rel_tol: 2e-3 },
        { id: "stop", label: "Stopband peak |H|", value: stop, solver: "windowed_filter_response", key: "stop_peak", params: checkParams, rel_tol: 2e-3 },
      ]}
    >
      <Plot
        xLabel="t (s)"
        yLabel="h(t)"
        xDomain={view}
        bands={[{ from: view[0], to: 0, style: "warn" }]}
        markers={[{ x: 0, label: "t = 0" }, ...(type === "highpass" ? [{ x: delay, label: "δ(t − t_d)", style: "secondary" }] : [])]}
        series={[
          { id: "ideal", label: "ideal h(t)", style: "muted", points: ts.map((t) => [t, ideal(t)]) },
          { id: "real", label: `truncated ĥ(t), ${taper === "hamming" ? "Hamming" : "rectangular"} window`, style: "primary", points: p.ts.map((t, i) => [t, p.h[i]]) },
        ]}
        ariaLabel="Ideal and truncated impulse responses; shaded where t < 0"
      />
      <Plot
        xLabel={axis}
        yLabel="|H|"
        xDomain={[0, fMax * k]}
        series={[
          { id: "ideal", label: "ideal |H|", style: "muted", points: fs.map((v) => [v * k, idealGain(type, W, f0, v)]) },
          { id: "real", label: "practical |H|", style: "primary", points: fs.map((v, i) => [v * k, gain[i]]) },
        ]}
        ariaLabel="Ideal and practical gain"
      />
    </ViewLayout>
  );
}
