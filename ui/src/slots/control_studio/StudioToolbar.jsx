export function StudioToolbar({ title, resultsStale, zoomPct, onUndo, onRedo, onSimulate, onFit, onZoomIn, onZoomOut, canRedo }) {
  const pct = Math.round((zoomPct || 1) * 100);
  return (
    <header className="studio-bar" aria-label="Studio toolbar">
      <div className="studio-bar-title">
        <strong className="studio-bar-heading">{title || "Untitled diagram"}</strong>
      </div>
      <div className="studio-bar-actions">
        <button type="button" className="cs-btn cs-btn-secondary" onClick={onUndo}>
          Undo
        </button>
        {canRedo ? (
          <button type="button" className="cs-btn cs-btn-secondary" onClick={onRedo}>
            Redo
          </button>
        ) : null}
        <button type="button" className="cs-btn cs-btn-secondary" onClick={onFit}>
          Fit
        </button>
        <span className="studio-zoom-label tabular-nums" aria-live="polite">
          {pct}%
        </span>
        <button type="button" className="cs-btn cs-btn-secondary" onClick={onZoomOut} aria-label="Zoom out">
          −
        </button>
        <button type="button" className="cs-btn cs-btn-secondary" onClick={onZoomIn} aria-label="Zoom in">
          +
        </button>
        <button
          type="button"
          className={`cs-btn cs-btn-primary cs-simulate-btn${resultsStale ? " is-stale" : ""}`}
          onClick={onSimulate}
        >
          {resultsStale ? "Simulate again" : "Simulate"}
        </button>
      </div>
    </header>
  );
}
