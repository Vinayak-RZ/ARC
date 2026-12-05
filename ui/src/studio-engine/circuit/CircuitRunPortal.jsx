import { createPortal } from "react-dom";
import { ChevronDown, Play } from "lucide-react";
import { useEffect, useState } from "react";

/** Mounts the Run simulation split button into AppShell's #arc-topbar-right. */
export function CircuitRunPortal({ simBusy, onRun }) {
  const [host, setHost] = useState(null);
  useEffect(() => {
    setHost(document.getElementById("arc-topbar-right"));
  }, []);
  if (!host) return null;
  return createPortal(
    <div className="cs-run-split" role="group" aria-label="Run simulation">
      <button
        type="button"
        className="cs-simulate-btn studio-circuit-simulate-btn"
        data-testid="run-simulation"
        disabled={simBusy}
        onClick={onRun}
      >
        <Play size={13} strokeWidth={2} aria-hidden fill="currentColor" />
        {simBusy ? "Simulating…" : "Run simulation"}
      </button>
      <button
        type="button"
        className="cs-run-chevron"
        aria-label="Run options"
        disabled={simBusy}
        title="Run simulation (ngspice transient)"
        onClick={onRun}
      >
        <ChevronDown size={14} strokeWidth={1.75} aria-hidden />
      </button>
    </div>,
    host,
  );
}
