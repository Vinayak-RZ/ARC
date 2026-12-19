import { PRESETS } from "./presets.js";

export function StatusChip({ status, testId }) {
  return (
    <span className={`cs-status-chip is-${status.toLowerCase()}`} role="status" data-testid={testId}>
      {status}
    </span>
  );
}

export function StudioToolbar({
  presetId,
  onPreset,
  status,
  resultsStale,
  zoomPct,
  onUndo,
  onRedo,
  onSimulate,
  onFit,
  onZoomIn,
  onZoomOut,
}) {
  const pct = Math.round((zoomPct || 1) * 100);
  return (
    <header className="studio-bar" aria-label="Studio toolbar">
      <select
        className="cs-preset-select"
        aria-label="Preset"
        value={presetId || ""}
        onChange={(e) => e.target.value && onPreset?.(e.target.value)}
      >
        {presetId ? null : (
          <option value="" disabled>
            Preset
          </option>
        )}
        {PRESETS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.title}
          </option>
        ))}
      </select>
      <div className="studio-bar-actions">
        <button type="button" className="cs-btn cs-btn-secondary" onClick={onUndo}>
          Undo
        </button>
        <button type="button" className="cs-btn cs-btn-secondary" onClick={onRedo}>
          Redo
        </button>
        <button type="button" className="cs-btn cs-btn-secondary" onClick={onFit}>
          Fit
        </button>
        <button type="button" className="cs-btn cs-btn-secondary" onClick={onZoomOut} aria-label="Zoom out">
          −
        </button>
        <span className="studio-zoom-label tabular-nums" aria-live="polite">
          {pct}%
        </span>
        <button type="button" className="cs-btn cs-btn-secondary" onClick={onZoomIn} aria-label="Zoom in">
          +
        </button>
      </div>
      <StatusChip status={status} testId="cs-toolbar-status" />
      <button
        type="button"
        className={`cs-btn cs-btn-primary cs-simulate-btn${resultsStale ? " is-stale" : ""}`}
        onClick={onSimulate}
      >
        {resultsStale ? "Simulate again" : "Simulate"}
      </button>
    </header>
  );
}
