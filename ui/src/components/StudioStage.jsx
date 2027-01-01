import { useEffect } from "react";
import { useStageTopBar } from "../bcSubject.js";
import "./studio-stage.css";

/** The short coloured stage at the top of a studio: its name, then what you switch or read. The working area below stays white. */
export function StudioStage({ subject, title, children }) {
  useEffect(useStageTopBar(subject), [subject]);
  return (
    <header className="st-stage bc-stage-pills" data-subject={subject}>
      <h1>{title}</h1>
      {children}
    </header>
  );
}
