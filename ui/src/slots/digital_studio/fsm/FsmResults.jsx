import { useState } from "react";

const PANELS = [
  ["table", "State table", "present state, next state, output"],
  ["design", "Design", "flip-flop and output equations"],
  ["sim", "Simulation", "inputs, state and outputs per clock"],
];

/**
 * The State machine results dock: three panels side by side on wide screens; below 1180px the State table
 * stays on the left and Simulation | Design become tabs on the right (CSS decides; all panels stay mounted).
 */
export function FsmResults({ head, panels }) {
  const [tab, setTab] = useState("sim");
  return (
    <div className="ds-dock ds-fsm-dock" data-narrow-tab={tab}>
      <div className="ds-dock-head">
        <h3 className="ds-dock-title">Results</h3>
        <span className="ds-dock-spacer" />
        {head}
      </div>
      <div className="ds-panels">
        <div className="ds-narrow-tabs" role="tablist">
          {PANELS.filter(([id]) => id !== "table")
            .reverse()
            .map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-active" : ""} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
        </div>
        {PANELS.map(([id, label, caption]) => (
          <section key={id} className={`ds-panel${tab === id ? " is-tab-active" : ""}`} aria-label={label} data-panel={id}>
            <header className="ds-panel-head">
              <h4>{label}</h4>
              <span>{caption}</span>
            </header>
            {panels[id]}
          </section>
        ))}
      </div>
    </div>
  );
}
