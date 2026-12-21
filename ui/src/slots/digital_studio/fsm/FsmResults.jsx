import { useState } from "react";

const PANELS = [
  ["table", "State table", "present state, next state, output"],
  ["design", "Design", "flip-flop and output equations"],
  ["sim", "Simulation", "inputs, state and outputs per clock"],
  ["timing", "Timing", "slack of each equation at the clock"],
];

/**
 * The State machine results dock. Wide: State table | Design | (Simulation or Timing, as tabs in the
 * right panel's header). Below 1180px the State table stays on the left and Simulation | Design | Timing
 * become tabs on the right (CSS decides; all panels stay mounted).
 */
export function FsmResults({ head, panels, timingBad = false }) {
  const [tab, setTab] = useState("sim");
  const right = tab === "timing" ? "timing" : "sim";
  const TabDot = () => (timingBad ? <i className="ds-tab-dot" aria-label="a path fails" /> : null);
  return (
    <div className="ds-dock ds-fsm-dock" data-narrow-tab={tab} data-right={right}>
      <div className="ds-dock-head">
        <h3 className="ds-dock-title">Results</h3>
        <span className="ds-dock-spacer" />
        {head}
      </div>
      <div className="ds-panels">
        <div className="ds-narrow-tabs" role="tablist">
          {["sim", "design", "timing"].map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-active" : ""} onClick={() => setTab(id)}>
              {PANELS.find((p) => p[0] === id)[1]}
              {id === "timing" ? <TabDot /> : null}
            </button>
          ))}
        </div>
        {PANELS.map(([id, label, caption]) => (
          <section key={id} className={`ds-panel${tab === id || (id === "sim" && tab === "sim") ? " is-tab-active" : ""}`} aria-label={label} data-panel={id}>
            <header className="ds-panel-head">
              {id === "sim" || id === "timing" ? (
                <div className="ds-panel-tabs" role="tablist" aria-label="Right panel">
                  <button type="button" role="tab" aria-selected={right === "sim"} className={right === "sim" ? "is-active" : ""} onClick={() => setTab("sim")}>
                    Simulation
                  </button>
                  <button type="button" role="tab" aria-selected={right === "timing"} className={right === "timing" ? "is-active" : ""} onClick={() => setTab("timing")}>
                    Timing
                    <TabDot />
                  </button>
                </div>
              ) : (
                <h4>{label}</h4>
              )}
              <span>{caption}</span>
            </header>
            {panels[id]}
          </section>
        ))}
      </div>
    </div>
  );
}
