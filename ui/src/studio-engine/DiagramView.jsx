import { drawingsOf, validateDiagram } from "./spec.js";
import { Schematic } from "./renderers/Schematic.jsx";
import { Waveform } from "./renderers/Waveform.jsx";

/** The drawings of a run, or its curves. `panels` picks which: see drawingsOf and figuresOf in spec.js. */
export function DiagramView({ diagram, panels = drawingsOf(diagram) }) {
  if (validateDiagram(diagram).length) return <p className="hint">This drawing could not be made.</p>;
  return (
    <div className="se-diagram-view">
      {panels.map((panel, i) =>
        panel.kind === "waveform" ? (
          <Waveform key={panel.title || i} panel={panel} />
        ) : (
          <section key={panel.title || i} className="se-panel">
            <h3>{diagram.title}</h3>
            {panel.title ? <p className="hint">{panel.title}</p> : null}
            <Schematic panel={panel} />
          </section>
        ),
      )}
    </div>
  );
}
