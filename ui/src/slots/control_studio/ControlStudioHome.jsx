import { lazy, Suspense, useState } from "react";
import { ControlStudio } from "./ControlStudio.jsx";
import "../../explore/kit/explore.css";
import { StudioStage } from "../../components/StudioStage.jsx";

const ExploreLoop = lazy(() => import("../../explore/lessons/feedback-loop/index.jsx"));
const MODES = [
  { id: "explore", label: "Explore", note: "Learn the ideas by dragging things." },
  { id: "build", label: "Build", note: "Draw your own loop from blocks and have Arc check it." },
];

/** Control Studio: Explore (learn by dragging) and Build (the block editor). `?mode=explore` links straight to it. */
export function ControlStudioHome(props) {
  const [mode, setMode] = useState(() => (new URLSearchParams(window.location.search).get("mode") === "explore" ? "explore" : "build"));
  function pick(next) {
    setMode(next);
    const url = new URL(window.location.href);
    if (next === "explore") url.searchParams.set("mode", "explore");
    else url.searchParams.delete("mode");
    window.history.replaceState(window.history.state, "", url);
  }
  return (
    <div className="cx-pane">
      <StudioStage subject="control" title="Control Studio">
        <div className="rv-segmented" role="group" aria-label="Control Studio view">
          {MODES.map((m) => <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => pick(m.id)}>{m.label}</button>)}
        </div>
        <p className="st-note is-hint">{MODES.find((m) => m.id === mode).note}</p>
      </StudioStage>
      {mode === "explore" ? <Suspense fallback={<div className="cx" />}><div className="cx"><ExploreLoop /></div></Suspense> : <ControlStudio {...props} />}
    </div>
  );
}
