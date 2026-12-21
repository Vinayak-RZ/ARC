import { useReactFlow, useStore } from "@xyflow/react";
import {
  CircuitBoard,
  Grid3x3,
  LoaderCircle,
  Maximize2,
  Minus,
  Play,
  Plus,
  Redo2,
  ShieldCheck,
  Timer,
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
const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "") ? "Cmd" : "Ctrl";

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
  statusText,
  onUndo,
  onRedo,
  canUndo = true,
  canRedo = true,
  onValidate,
  onFit,
  onBuildKmap,
  onSimulate,
}) {
  const { zoomIn, zoomOut } = useReactFlow();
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
        <button
          type="button"
          className="cs-tool-btn is-icon"
          onClick={onUndo}
          disabled={!canUndo}
          title={`Undo (${MOD}+Z)`}
          aria-label="Undo"
          aria-keyshortcuts="Control+Z Meta+Z"
        >
          <Undo2 {...ICON} />
        </button>
        <button
          type="button"
          className="cs-tool-btn is-icon"
          onClick={onRedo}
          disabled={!canRedo}
          title={`Redo (${MOD}+Shift+Z or ${MOD}+Y)`}
          aria-label="Redo"
          aria-keyshortcuts="Control+Shift+Z Control+Y Meta+Shift+Z"
        >
          <Redo2 {...ICON} />
        </button>
      </div>

      <div className="cs-tool-group" role="group" aria-label="Zoom">
        <button
          type="button"
          className="cs-tool-btn is-icon"
          onClick={() => zoomOut({ duration: 120 })}
          disabled={view === "seq"}
          title="Zoom out"
          aria-label="Zoom out"
        >
          <Minus {...ICON} />
        </button>
        <span className="cs-tool-readout tabular-nums" aria-live="polite" title="Zoom">
          {view === "seq" ? 100 : pct}%
        </span>
        <button
          type="button"
          className="cs-tool-btn is-icon"
          onClick={() => zoomIn({ duration: 120 })}
          disabled={view === "seq"}
          title="Zoom in"
          aria-label="Zoom in"
        >
          <Plus {...ICON} />
        </button>
        <button
          type="button"
          className="cs-tool-btn is-icon"
          onClick={onFit}
          disabled={view === "seq"}
          title="Fit the diagram to the canvas"
          aria-label="Fit"
        >
          <Maximize2 {...ICON} />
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
        <button
          type="button"
          className={`cs-tool-btn${view === "seq" ? " is-active" : ""}`}
          aria-pressed={view === "seq"}
          onClick={() => onView("seq")}
        >
          <Timer {...ICON} />
          <span className="ds-lbl-long">Sequential timing</span>
          <span className="ds-lbl-short">Sequential</span>
        </button>
      </div>

      {view === "fsm" ? (
        <div className="cs-tool-group ds-fade" role="group" aria-label="Machine type">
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
      ) : null}

      <div className="ds-bar-actions">
        {view === "fsm" ? (
          <>
          <button type="button" className="cs-btn cs-btn-secondary ds-bar-btn" onClick={onValidate} aria-label="Validate" title="Validate the machine">
            <ShieldCheck {...ICON} />
            <span>Validate</span>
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
          {view === "logic" ? (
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
          ) : null}
          <span className="ds-bar-status ds-fade">
            <StatusChip
              status={logicStatus || "Unchecked"}
              testId="logic-status"
              title={statusText || statusTitle(logicStatus, logicInputCount)}
            />
          </span>
          </>
        )}
      </div>
    </header>
  );
}
