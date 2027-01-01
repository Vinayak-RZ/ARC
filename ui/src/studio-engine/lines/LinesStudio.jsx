import { useState } from "react";
import { useLayout } from "../../store.js";
import { Bench } from "../bench/Bench.jsx";
import { LinesPlay, START } from "./LinesPlay.jsx";

/** Transmission lines: waves you can watch, with the load-on-a-chart study one chip away. */
export function LinesStudio({ onNavigate }) {
  // Values sent by an agent are for the chart, so they open it.
  const [mode, setMode] = useState(() => (new URLSearchParams(window.location.search).get("pm") === "chart" || useLayout.getState().studioPrefill?.kind === "smith" ? "chart" : "play"));
  const [values, setValues] = useState(START);
  const pick = (next) => {
    setMode(next);
    const url = new URL(window.location.href);
    if (next === "chart") url.searchParams.set("pm", next);
    else url.searchParams.delete("pm");
    window.history.replaceState(window.history.state, "", url);
  };
  const modes = (
    <div className="ln-modes" role="group" aria-label="View">
      {[["play", "Play"], ["chart", "Chart"]].map(([id, name]) => <button key={id} type="button" className={mode === id ? "chip is-pressed" : "chip"} aria-pressed={mode === id} onClick={() => pick(id)}>{name}</button>)}
    </div>
  );
  return mode === "play" ? <LinesPlay values={values} setValues={setValues} modes={modes} /> : <Bench studio="smith" onNavigate={onNavigate} extra={modes} />;
}
