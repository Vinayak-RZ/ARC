/** Neutral, view-agnostic loading state: a toolbar bar plus a canvas block, so no page flashes another page's skeleton. */
export function PageLoading({ label = "Loading" }) {
  return (
    <div className="page-loading" role="status" aria-live="polite" aria-label={label}>
      <div className="page-loading-bar" aria-hidden="true">
        <span className="page-loading-bone" style={{ width: 140 }} />
        <span className="page-loading-bone" style={{ width: 72 }} />
        <span className="page-loading-bone" style={{ width: 72 }} />
        <span className="page-loading-bone is-end" style={{ width: 104 }} />
      </div>
      <div className="page-loading-body" aria-hidden="true">
        <span className="page-loading-bone is-block" />
      </div>
      <span className="visually-hidden">{label}…</span>
    </div>
  );
}
