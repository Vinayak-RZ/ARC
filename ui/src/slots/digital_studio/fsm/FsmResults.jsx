import { useState } from "react";

const PANELS = [
  ["table", "State table", "present state, next state, output"],
  ["design", "Design", "flip-flop and output equations"],
  ["sim", "Simulation", "inputs, state and outputs per clock"],
];

/**
 * The State machine results dock: three panels side by side on wide screens, the same three as tabs
 * below 1200px (CSS decides; all panels stay mounted so nothing resets when the width changes).
 */
export function FsmResults({ head, panels }) {
  const [tab, setTab] = useState("table");
  return (
    <div className="ds-dock ds-fsm-dock" data-narrow-tab={tab}>
      <div className="ds-dock-head">
        <h3 className="ds-dock-title">Results</h3>
        <div className="ds-dock-tabs ds-narrow-tabs" role="tablist">
          {PANELS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-active" : ""} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
        <span className="ds-dock-spacer" />
        {head}
      </div>
      <div className="ds-panels">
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
