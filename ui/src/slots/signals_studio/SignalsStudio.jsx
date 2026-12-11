import { useCallback, useRef, useState } from "react";
import { ClockContext } from "./parts.jsx";
import { SharedProvider, ViewProvider, useSharedStudio } from "./shared.jsx";
import { ConvolutionView } from "./ConvolutionView.jsx";
import { FourierSeriesView } from "./FourierSeriesView.jsx";
import { FourierTransformView } from "./FourierTransformView.jsx";
import { LaplaceView } from "./LaplaceView.jsx";
import { SamplingView } from "./SamplingView.jsx";
import "./signals-studio.css";

/** Views in tab order. */
export const VIEWS = [
  { id: "convolution", label: "Convolution", hint: "Flip, slide, multiply, integrate", Component: ConvolutionView },
  { id: "series", label: "Fourier series", hint: "Build a periodic wave from harmonics", Component: FourierSeriesView },
  { id: "transform", label: "Fourier transform", hint: "Time and frequency, side by side", Component: FourierTransformView },
  { id: "laplace", label: "Laplace / s-plane", hint: "Drag poles and zeros", Component: LaplaceView },
  { id: "sampling", label: "Sampling", hint: "Nyquist, spectral copies and aliasing", Component: SamplingView },
];

function initialView() {
  const id = new URLSearchParams(window.location.search).get("sv");
  return VIEWS.some((v) => v.id === id) ? id : VIEWS[0].id;
}

const viewLabel = (id) => VIEWS.find((v) => v.id === id)?.label || id;

export function SignalsStudio() {
  const [view, setViewRaw] = useState(initialView);
  const [running, setRunningRaw] = useState(false);
  const current = VIEWS.find((v) => v.id === view) || VIEWS[0];

  // `quiet` marks changes that came from the shared state, so they aren't reported straight back.
  const setView = useCallback((id, { quiet = false } = {}) => {
    if (!VIEWS.some((v) => v.id === id)) return;
    setViewRaw(id);
    const url = new URL(window.location.href);
    url.searchParams.set("sv", id);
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
      <header className="ss-toolbar">
        <h2 className="ss-title">Signals Studio</h2>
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
        <p className={`ss-agent-note${studio.notice ? " is-visible" : ""}`} role="status" aria-live="polite">
          {studio.notice}
        </p>
        <button
          type="button"
          className={`ss-button ss-run${running ? " is-running" : ""}`}
          aria-pressed={running}
          onClick={() => setRunning(!running)}
        >
          {running ? "■ Stop" : "▶ Start"}
        </button>
      </header>
      <SharedProvider value={studio.value}>
        <ViewProvider value={current.id}>
          <ClockContext.Provider value={running}>
            <current.Component key={current.id} />
          </ClockContext.Provider>
        </ViewProvider>
      </SharedProvider>
    </div>
  );
}
