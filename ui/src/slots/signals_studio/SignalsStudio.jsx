import { lazy, Suspense, useCallback, useLayoutEffect, useRef, useState } from "react";
import { ClockContext, FreqContext } from "./parts.jsx";
import { SharedProvider, ViewProvider, useSharedStudio } from "./shared.jsx";
import { ConvolutionView } from "./ConvolutionView.jsx";
import { FourierSeriesView } from "./FourierSeriesView.jsx";
import { FourierTransformView } from "./FourierTransformView.jsx";
import { LaplaceView } from "./LaplaceView.jsx";
import { SamplingView } from "./SamplingView.jsx";
import { FiltersView } from "./FiltersView.jsx";
import { DiscreteView } from "./DiscreteView.jsx";
import { LtiView } from "./LtiView.jsx";
import { BuildBench } from "./build/BuildBench.jsx";
import "./signals-studio.css";
import { StudioStage } from "../../components/StudioStage.jsx";
import "../../studio-align.css";
import { PageLoading } from "../../components/PageLoading.jsx";

// Loaded only when asked for, so Build and Explore stay as light as they were.
const MusicView = lazy(() => import("./music/MusicView.jsx").then((m) => ({ default: m.MusicView })));

/** Views in tab order. */
export const VIEWS = [
  { id: "convolution", label: "Convolution", hint: "Flip, slide, multiply, integrate", Component: ConvolutionView },
  { id: "series", label: "Fourier series", hint: "Build a periodic wave from harmonics", Component: FourierSeriesView },
  { id: "transform", label: "Fourier transform", hint: "Time and frequency, side by side", Component: FourierTransformView },
  { id: "laplace", label: "Laplace / s-plane", hint: "Drag poles and zeros", Component: LaplaceView },
  { id: "sampling", label: "Sampling", hint: "Nyquist, spectral copies and aliasing", Component: SamplingView },
  { id: "filters", label: "Filters", hint: "Ideal vs practical filters, causality", Component: FiltersView },
  { id: "discrete", label: "Discrete-time", hint: "DTFT, DTFS and periodic sequences", Component: DiscreteView },
  { id: "lti", label: "LTI system", hint: "One input, one system: convolution, Fourier and Laplace together", Component: LtiView },
];

const UNIT_KEY = "arc.signals.freqUnit";

function initialView() {
  const id = new URLSearchParams(window.location.search).get("sv");
  return VIEWS.some((v) => v.id === id) ? id : VIEWS[0].id;
}

const viewLabel = (id) => VIEWS.find((v) => v.id === id)?.label || id;

/** `sv=music` opens Music and a link to one of the eight pages opens Explore; otherwise you start at the bench. */
const initialMode = () => {
  const sv = new URLSearchParams(window.location.search).get("sv");
  return sv === "music" ? "music" : sv !== null ? "explore" : "build";
};

export function SignalsStudio() {
  const [view, setViewRaw] = useState(initialView);
  const [mode, setModeRaw] = useState(initialMode);
  const [running, setRunningRaw] = useState(false);
  // f (Hz) or ω (rad/s) on frequency axes and readouts; a display preference, kept per browser.
  const [freqUnit, setFreqUnitRaw] = useState(() => (window.localStorage?.getItem(UNIT_KEY) === "w" ? "w" : "f"));
  const setFreqUnit = (u) => {
    setFreqUnitRaw(u);
    try {
      window.localStorage?.setItem(UNIT_KEY, u);
    } catch {
      // private mode: the choice just isn't remembered
    }
  };
  // The first draw of a lazily loaded page is thrown away whenever anything else on the page updates, and the
  // mascot does so every frame: a view that takes longer than that to draw would never open. So the frame of
  // the studio mounts first, and the view follows from a layout effect, which React always finishes.
  const [mounted, setMounted] = useState(false);
  useLayoutEffect(() => setMounted(true), []);
  const current = VIEWS.find((v) => v.id === view) || VIEWS[0];

  const setMode = (m) => {
    setModeRaw(m);
    const url = new URL(window.location.href);
    if (m === "build") url.searchParams.delete("sv");
    else url.searchParams.set("sv", m === "music" ? m : view);
    window.history.replaceState(window.history.state, "", url);
    if (m === "explore") shared.current?.reportView(view);
  };
  // `quiet` marks changes that came from the shared state, so they aren't reported straight back.
  const setView = useCallback((id, { quiet = false, show = false } = {}) => {
    if (!VIEWS.some((v) => v.id === id)) return;
    setViewRaw(id);
    // An agent that opens a page takes you to it; the stored page read at load does not leave the bench.
    if (show) setModeRaw("explore");
    const url = new URL(window.location.href);
    // A stored page that arrives late does not take the student out of Music.
    if (show || !quiet || (url.searchParams.has("sv") && url.searchParams.get("sv") !== "music")) url.searchParams.set("sv", id);
    window.history.replaceState(window.history.state, "", url);
    if (!quiet) shared.current?.reportView(id);
  }, []);
  const setRunning = useCallback((r, { quiet = false } = {}) => {
    setRunningRaw(r);
    if (!quiet) shared.current?.reportRunning(r);
  }, []);

  const studio = useSharedStudio({ view, setView, running, setRunning, viewLabel });
  const shared = useRef(studio);
  shared.current = studio;

  return (
    <div className="ss-studio" data-testid="signals-studio">
      <StudioStage subject="signals" title="Signals Studio">
      <div className="ss-mode" role="group" aria-label="How to use Signals">
        {[["build", "Build"], ["explore", "Explore"], ["music", "Music"]].map(([id, text]) => (
          <button key={id} type="button" className={mode === id ? "chip is-pressed" : "chip"} aria-pressed={mode === id} onClick={() => setMode(id)}>{text}</button>
        ))}
      </div>
      {mode === "music" ? null : (
      <div className={`ss-toolbar${mode === "build" ? " is-build" : ""}`}>
        {mode === "explore" ? (
        <nav className="ss-tabs" role="tablist" aria-label="Signals views">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={v.id === current.id}
              className={`ss-tab${v.id === current.id ? " is-active" : ""}`}
              aria-description={v.hint}
              onClick={() => setView(v.id)}
            >
              {v.label}
            </button>
          ))}
        </nav>
        ) : null}
        <p className={`ss-agent-note${studio.notice ? " is-visible" : ""}`} role="status" aria-live="polite">
          {studio.notice}
        </p>
        {mode === "explore" ? (
        <div className="ss-segment ss-units" role="radiogroup" aria-label="Frequency unit" title="Frequency axes and readouts in f (Hz) or ω (rad/s), as the notes write X(ω)">
          {[
            ["f", "f Hz"],
            ["w", "ω rad/s"],
          ].map(([id, text]) => (
            <button key={id} type="button" role="radio" aria-checked={freqUnit === id} className={freqUnit === id ? "is-active" : ""} onClick={() => setFreqUnit(id)}>
              {text}
            </button>
          ))}
        </div>
        ) : null}
        <button
          type="button"
          className={`ss-button ss-run${running ? " is-running" : ""}`}
          aria-pressed={running}
          onClick={() => setRunning(!running)}
        >
          {running ? "■ Stop" : "▶ Start"}
        </button>
      </div>
      )}
      </StudioStage>
      <SharedProvider value={studio.value}>
        <ViewProvider value={current.id}>
          <ClockContext.Provider value={running}>
            <FreqContext.Provider value={freqUnit}>
              {!mounted ? null : mode === "build" ? <BuildBench running={running} /> : mode === "explore" ? <current.Component key={current.id} /> : (
                <Suspense fallback={<PageLoading label="Opening Music" />}><MusicView /></Suspense>
              )}
            </FreqContext.Provider>
          </ClockContext.Provider>
        </ViewProvider>
      </SharedProvider>
    </div>
  );
}
