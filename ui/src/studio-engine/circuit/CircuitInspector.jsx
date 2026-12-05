/** Stub inspector for the Circuit Studio frame. Commit 4 fills the form. */
export function CircuitInspector({ selectedPart, parts, onSelect }) {
  if (!selectedPart) {
    return (
      <aside className="cs-inspector studio-circuit-inspector" aria-label="Inspector">
        <div className="cs-inspector-empty">
          <p>Select a component to inspect or edit it.</p>
          {parts?.length ? (
            <ul>
              {parts.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onSelect?.(p.id)}>
                    {p.data?.refdes || p.id}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </aside>
    );
  }
  return (
    <aside className="cs-inspector studio-circuit-inspector" aria-label="Inspector">
      <div className="cs-inspector-empty">
        <p>
          <strong>{selectedPart.data?.refdes || selectedPart.id}</strong>
        </p>
        <p className="hint">Inspector fields land in the next pass.</p>
      </div>
    </aside>
  );
}
