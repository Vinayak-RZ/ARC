import { useRef } from "react";
import { useResizable } from "../../shell/useResizable.js";
import { Splitter } from "../../shell/Splitter.jsx";

export function LabShell({ title, controls, children, readouts, check, exampleId, onOpenExample }) {
  const gridRef = useRef(null);
  const controlsSplit = useResizable({
    key: "lab.controls", cssVar: "--lab-controls-w", axis: "x", defaultPx: 280, minPx: 220, maxPx: 560,
    side: "start", containerRef: gridRef, minOtherPx: 400,
  });
  return (
    <div className="lab-shell">
      <h2>{title}</h2>
      <div className="lab-shell-grid" ref={gridRef}>
        <aside className="lab-controls">{controls}</aside>
        <div className="lab-main">
          {children}
          {readouts ? <div className="lab-readouts">{readouts}</div> : null}
          {check ? <div className="lab-check">{check}</div> : null}
          {exampleId && onOpenExample ? (
            <button type="button" className="button-secondary" onClick={() => onOpenExample(exampleId)}>
              Open matching problem
            </button>
          ) : null}
        </div>
        <Splitter
          resizable={controlsSplit}
          label="Resize controls column"
          media="(min-width: 901px)"
          frameStyle={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "var(--lab-controls-w, 280px)" }}
        />
      </div>
    </div>
  );
}
