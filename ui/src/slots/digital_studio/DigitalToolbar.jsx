import { useReactFlow, useStore } from "@xyflow/react";
import {
  CircuitBoard,
  Grid3x3,
  LoaderCircle,
  Minimize2,
  Minus,
  Play,
  Plus,
  Redo2,
  ShieldCheck,
  Undo2,
  Workflow,
} from "lucide-react";
import { StatusChip, statusTitle } from "./logic/StatusChip.jsx";

const ICON = { size: 15, strokeWidth: 1.75, "aria-hidden": true };

/**
 * One toolbar for both views so switching sections never moves the left-hand controls.
 * Left: example, history, zoom, section. Middle: context actions. Right: the one primary
 * action (Simulate in State machine) or the live status chip (Logic & timing).
 */
export function DigitalToolbar({
  presetValue,
  presetOptions,
  onPreset,
  view,
  onView,
  machineType,
  onMachine,
  resultsStale,
  simRunning = false,
  logicStatus,
  logicInputCount = 0,
  onUndo,
  onRedo,
  onValidate,
  onMinimize,
  onBuildKmap,
  onSimulate,
}) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const zoom = useStore((s) => s.transform[2]);
  const pct = Math.round((zoom || 1) * 100);
  const inList = presetOptions.some((p) => p.id === presetValue);
  return (
    <header className="studio-bar ds-bar" aria-label="Digital Studio toolbar">
      <label className="cs-preset-field">
        <span className="cs-preset-label">Example</span>
        <select
          className="cs-preset-select"
          aria-label="Preset"
          value={inList ? presetValue : ""}
          onChange={(e) => e.target.value && onPreset(e.target.value)}
        >
          {inList ? null : (
            <option value="" disabled>
              Choose
            </option>
          )}
          {presetOptions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>

      <div className="cs-tool-group" role="group" aria-label="History">
        <button type="button" className="cs-tool-btn is-icon" onClick={onUndo} title="Undo" aria-label="Undo">
          <Undo2 {...ICON} />
        </button>
        <button type="button" className="cs-tool-btn is-icon" onClick={onRedo} title="Redo" aria-label="Redo">
          <Redo2 {...ICON} />
        </button>
      </div>

      <div className="cs-tool-group" role="group" aria-label="Zoom">
        <button
          type="button"
          className="cs-tool-btn is-icon"
          onClick={() => zoomOut({ duration: 120 })}
          title="Zoom out"
          aria-label="Zoom out"
        >
          <Minus {...ICON} />
        </button>
        <span className="cs-tool-readout tabular-nums" aria-live="polite" title="Zoom">
          {pct}%
        </span>
        <button
          type="button"
          className="cs-tool-btn is-icon"
          onClick={() => zoomIn({ duration: 120 })}
          title="Zoom in"
          aria-label="Zoom in"
        >
          <Plus {...ICON} />
        </button>
        <button
          type="button"
          className="cs-tool-btn"
          onClick={() => fitView({ padding: 0.28, maxZoom: 1.1, duration: 150 })}
          title="Fit the diagram to the canvas"
          aria-label="Fit"
        >
          <span>Fit</span>
        </button>
      </div>

      <div className="cs-tool-group" role="group" aria-label="View">
        <button
          type="button"
          className={`cs-tool-btn${view === "fsm" ? " is-active" : ""}`}
          aria-pressed={view === "fsm"}
          onClick={() => onView("fsm")}
        >
          <Workflow {...ICON} />
          <span>State machine</span>
        </button>
        <button
          type="button"
          className={`cs-tool-btn${view === "logic" ? " is-active" : ""}`}
          aria-pressed={view === "logic"}
          onClick={() => onView("logic")}
        >
          <CircuitBoard {...ICON} />
          <span>Logic &amp; timing</span>
        </button>
      </div>

      {view === "fsm" ? (
        <>
          <div className="cs-tool-group" role="group" aria-label="Machine type">
            {["moore", "mealy"].map((m) => (
              <button
                key={m}
                type="button"
                className={`cs-tool-btn${machineType === m ? " is-active" : ""}`}
                aria-pressed={machineType === m}
                onClick={() => onMachine(m)}
              >
                <span>{m === "moore" ? "Moore" : "Mealy"}</span>
              </button>
            ))}
          </div>
          <button type="button" className="cs-btn cs-btn-secondary ds-bar-btn" onClick={onValidate} aria-label="Validate" title="Validate the machine">
            <ShieldCheck {...ICON} />
            <span>Validate</span>
          </button>
          <button type="button" className="cs-btn cs-btn-secondary ds-bar-btn" onClick={onMinimize} aria-label="Minimize" title="Minimize the K-map">
            <Minimize2 {...ICON} />
            <span>Minimize</span>
          </button>
          <button
            type="button"
            className={`cs-btn cs-btn-primary cs-simulate-btn${resultsStale ? " is-stale" : ""}`}
            onClick={onSimulate}
            disabled={simRunning}
            aria-busy={simRunning || undefined}
          >
            {simRunning ? <LoaderCircle {...ICON} className="cs-spin" /> : <Play {...ICON} fill="currentColor" />}
            <span>{simRunning ? "Simulating\u2026" : resultsStale ? "Simulate again" : "Simulate"}</span>
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="cs-btn cs-btn-secondary ds-bar-btn"
            onClick={onBuildKmap}
            title="Turn the minimised K-map expression into gates"
            aria-label="Build from K-map"
          >
            <Grid3x3 {...ICON} />
            <span>Build from K-map</span>
          </button>
          <span className="ds-bar-status">
            <StatusChip
              status={logicStatus || "Unchecked"}
              testId="logic-status"
              title={statusTitle(logicStatus, logicInputCount)}
            />
          </span>
        </>
      )}
    </header>
  );
}
