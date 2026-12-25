import { LoaderCircle, Minus, Play, Plus, Redo2, Undo2 } from "lucide-react";
import { PRESETS } from "./presets.js";

export function StatusChip({ status, testId }) {
  return (
    <span className={`cs-status-chip is-${status.toLowerCase()}`} role="status" data-testid={testId}>
      {status}
    </span>
  );
}

const ICON = { size: 15, strokeWidth: 1.75, "aria-hidden": true };

export function StudioToolbar({
  presetId,
  onPreset,
  resultsStale,
  simRunning = false,
  zoomPct,
  onUndo,
  onRedo,
  onSimulate,
  live = false,
  onLive,
  onFit,
  onZoomIn,
  onZoomOut,
}) {
  const pct = Math.round((zoomPct || 1) * 100);
  return (
    <header className="studio-bar" aria-label="Studio toolbar">
      <label className="cs-preset-field">
        <span className="cs-preset-label">Example</span>
        <select
          className="cs-preset-select"
          aria-label="Preset"
          value={presetId || ""}
          onChange={(e) => e.target.value && onPreset?.(e.target.value)}
        >
          {presetId ? null : (
            <option value="" disabled>
              Choose
            </option>
          )}
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
      <div className="cs-tool-group" role="group" aria-label="History">
        <button type="button" className="cs-tool-btn" onClick={onUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
          <Undo2 {...ICON} />
          <span>Undo</span>
        </button>
        <button type="button" className="cs-tool-btn" onClick={onRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">
          <Redo2 {...ICON} />
          <span>Redo</span>
        </button>
      </div>
      <div className="cs-tool-group" role="group" aria-label="View">
        <button type="button" className="cs-tool-btn is-icon" onClick={onZoomOut} title="Zoom out" aria-label="Zoom out">
          <Minus {...ICON} />
        </button>
        <span className="cs-tool-readout tabular-nums" aria-live="polite" title="Zoom">
          {pct}%
        </span>
        <button type="button" className="cs-tool-btn is-icon" onClick={onZoomIn} title="Zoom in" aria-label="Zoom in">
          <Plus {...ICON} />
        </button>
        <button type="button" className="cs-tool-btn" onClick={onFit} title="Fit diagram to the canvas" aria-label="Fit">
          <span>Fit</span>
        </button>
      </div>
      <button type="button" className="cs-live" role="switch" aria-checked={live} onClick={onLive} title="Simulate after every change, and tune with sliders">
        <i aria-hidden />
        Live
      </button>
      <button
        type="button"
        className={`cs-btn cs-btn-primary cs-simulate-btn${resultsStale ? " is-stale" : ""}`}
        onClick={onSimulate}
        disabled={simRunning}
        aria-busy={simRunning || undefined}
      >
        {simRunning ? (
          <LoaderCircle {...ICON} className="cs-spin" />
        ) : (
          <Play {...ICON} fill="currentColor" />
        )}
        <span>{simRunning ? "Simulating…" : resultsStale ? "Simulate again" : "Simulate"}</span>
      </button>
    </header>
  );
}
