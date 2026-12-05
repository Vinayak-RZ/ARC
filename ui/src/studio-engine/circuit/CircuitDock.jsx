import { ChevronDown, ChevronUp, Info } from "lucide-react";

/** Stub dock for the Circuit Studio frame. Commit 6 fills waveforms. */
export function CircuitDock({
  collapsed,
  onToggle,
  tab,
  onTab,
  simBusy,
  sim,
  children,
}) {
  const status = simBusy
    ? "Simulating…"
    : sim?.ok
      ? `Simulation complete (${sim.engine || "ngspice"})`
      : "Not simulated";
  return (
    <section className="cs-dock studio-results studio-circuit-results" aria-live="polite">
      <div className="cs-dock-header">
        <div className="cs-dock-tabs" role="tablist" aria-label="Results">
          {["Waveforms", "Measurements", "Netlist"].map((name) => {
            const id = name.toLowerCase();
            return (
              <button
                key={id}
                type="button"
                role="tab"
                className="cs-dock-tab"
                aria-selected={tab === id}
                onClick={() => onTab(id)}
              >
                {name}
              </button>
            );
          })}
        </div>
        <div className="cs-dock-status">
          <span className={`cs-status-dot${sim?.ok && !simBusy ? " is-ok" : ""}`} aria-hidden />
          <span>{status}</span>
          <span className="cs-unverified-pill">
            <Info size={13} strokeWidth={1.75} aria-hidden />
            Unverified
          </span>
          <button
            type="button"
            className="cs-btn-tool"
            aria-expanded={!collapsed}
            aria-label="Toggle results dock"
            onClick={onToggle}
          >
            {collapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>
      {!collapsed ? <div className="cs-dock-body">{children}</div> : null}
    </section>
  );
}
