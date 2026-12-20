function describe(h) {
  const fixed = Object.entries(h.fixed || {})
    .map(([k, v]) => `${k}=${v}`)
    .join(", ");
  return { fixed, title: `${h.kind} hazard on ${h.output}` };
}

export function HazardPanel({ hazards, notice, stale, onReplay, onFix }) {
  return (
    <div className={`ds-hazards${stale ? " is-stale" : ""}`} data-testid="hazard-panel">
      {notice ? (
        <p className="ds-hazard-notice" role="status" data-testid="hazard-notice">
          {notice}
        </p>
      ) : null}
      {!hazards.length ? (
        <p className="hint">No hazards found for any single-input change.</p>
      ) : (
        <ul className="ds-hazard-list">
          {hazards.map((h, i) => {
            const d = describe(h);
            return (
              <li key={`${h.output}-${h.kind}-${h.changing}-${i}`} className="ds-hazard-row" data-testid="hazard-row">
                <button type="button" className="ds-hazard-main" onClick={() => onReplay(h)}>
                  <strong>{d.title}</strong>
                  <span className="hint">
                    when {h.changing} changes{d.fixed ? ` with ${d.fixed}` : ""}
                    {h.fix_term ? ` · consensus term ${h.fix_term}` : ""}
                  </span>
                </button>
                {h.fixable ? (
                  <button type="button" className="cs-btn cs-btn-secondary" onClick={() => onFix(h)}>
                    Add consensus term
                  </button>
                ) : (
                  <span className="hint">No automatic fix</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
