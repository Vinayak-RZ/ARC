import { useState } from "react";
import { ClockContext } from "./parts.jsx";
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

export function SignalsStudio() {
  const [view, setView] = useState(initialView);
  const [running, setRunning] = useState(false);
  const current = VIEWS.find((v) => v.id === view) || VIEWS[0];

  function pick(id) {
    setView(id);
    const url = new URL(window.location.href);
    url.searchParams.set("sv", id);
    window.history.replaceState(window.history.state, "", url);
  }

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
              onClick={() => pick(v.id)}
            >
              {v.label}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className={`ss-button ss-run${running ? " is-running" : ""}`}
          aria-pressed={running}
          onClick={() => setRunning((r) => !r)}
        >
          {running ? "■ Stop" : "▶ Start"}
        </button>
      </header>
      <ClockContext.Provider value={running}>
        <current.Component />
      </ClockContext.Provider>
    </div>
  );
}
