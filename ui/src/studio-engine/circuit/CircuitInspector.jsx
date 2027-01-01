import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { PARTS } from "../../slots/canvas/graph.js";
import { baseUnitForKind, fromDisplay, toDisplay, unitOptionsForKind } from "./circuitUnits.js";
import { WireUp } from "./WireUp.jsx";

const TYPE_OPTIONS = PARTS.filter((p) => p.type !== "junction" && p.type !== "vcvs" && p.type !== "opamp" && p.type !== "mutual");

const PARAM_LABEL = {
  resistor: "Resistance",
  inductor: "Inductance",
  capacitor: "Capacitance",
  source_v: "Voltage",
  source_i: "Current",
  switch: "State",
};

function MiniGlyph({ kind }) {
  if (kind === "resistor") {
    return (
      <svg width="24" height="14" viewBox="0 0 80 28" aria-hidden>
        <path d="M0 14 H14 L20 6 L32 22 L44 6 L56 22 L62 14 H80" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
    );
  }
  if (kind === "inductor") {
    return (
      <svg width="24" height="14" viewBox="0 0 80 28" aria-hidden>
        <path d="M0 18 H14 A6.5 6.5 0 0 1 27 18 A6.5 6.5 0 0 1 40 18 A6.5 6.5 0 0 1 53 18 A6.5 6.5 0 0 1 66 18 H80" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
    );
  }
  if (kind === "capacitor") {
    return (
      <svg width="24" height="14" viewBox="0 0 68 32" aria-hidden>
        <path d="M0 16 H29 M39 16 H68 M29 4 V28 M39 4 V28" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 44 64" aria-hidden>
      <circle cx="22" cy="32" r="17" fill="none" stroke="currentColor" strokeWidth="3" />
    </svg>
  );
}

export function CircuitInspector({
  selectedPart,
  parts,
  onSelect,
  onPatch,
  onChangeType,
  onDelete,
  displayMeta,
  onDisplayMeta,
  nodes,
  onConnect,
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const kind = selectedPart?.data?.kind;
  const units = unitOptionsForKind(kind);
  const si = Number(selectedPart?.data?.value);
  const initial = useMemo(() => (units ? toDisplay(kind, si) : null), [kind, si, units]);
  const [text, setText] = useState(initial?.text ?? "");
  const [unitId, setUnitId] = useState(initial?.unitId ?? "");

  useEffect(() => {
    if (!selectedPart || !units) return;
    const d = toDisplay(kind, Number(selectedPart.data?.value));
    setText(d.text);
    setUnitId(d.unitId);
  }, [selectedPart?.id, selectedPart?.data?.value, kind, units]);

  const idx = parts.findIndex((p) => p.id === selectedPart?.id);
  function cycle(dir) {
    if (!parts.length) return;
    const next = parts[(idx + dir + parts.length) % parts.length];
    onSelect?.(next.id);
  }

  function commitValue(nextText = text, nextUnit = unitId) {
    if (!selectedPart || !units) return;
    const siVal = fromDisplay(kind, nextText, nextUnit);
    if (siVal == null || siVal < 0 || (siVal === 0 && kind !== "switch")) return;
    onPatch?.(selectedPart.id, { value: siVal, unit: baseUnitForKind(kind) });
  }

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

  const meta = displayMeta?.[selectedPart.id] || {};
  const label = meta.label ?? selectedPart.data?.refdes ?? "";
  const showValue = meta.showValue !== false;
  const showUnits = meta.showUnits !== false;
  const showParams = kind !== "ground" && kind !== "diode" && kind !== "junction";

  return (
    <aside className="cs-inspector studio-circuit-inspector" aria-label="Inspector">
      <header className="cs-inspector-head">
        <span className="cs-inspector-title">
          <MiniGlyph kind={kind} />
          <strong>{selectedPart.data?.refdes || selectedPart.id}</strong>
        </span>
        <span className="cs-inspector-nav">
          <button type="button" aria-label="Previous part" onClick={() => cycle(-1)}>
            <ChevronLeft size={16} strokeWidth={1.75} />
          </button>
          <button type="button" aria-label="Next part" onClick={() => cycle(1)}>
            <ChevronRight size={16} strokeWidth={1.75} />
          </button>
        </span>
      </header>

      <section className="cs-inspector-section">
        <h3>Component</h3>
        <div className="cs-inspector-grid">
          <label htmlFor="cs-type">Type</label>
          <select
            id="cs-type"
            value={kind}
            onChange={(e) => onChangeType?.(selectedPart.id, e.target.value)}
          >
            {TYPE_OPTIONS.map((p) => (
              <option key={p.type} value={p.type}>
                {p.label}
              </option>
            ))}
          </select>
          <label htmlFor="cs-name">Name</label>
          <input
            id="cs-name"
            value={selectedPart.data?.refdes || ""}
            onChange={(e) => onPatch?.(selectedPart.id, { refdes: e.target.value })}
          />
        </div>
      </section>

      {showParams ? (
        <section className="cs-inspector-section">
          <h3>Parameters</h3>
          <div className="cs-inspector-grid">
            <label htmlFor="cs-param">{PARAM_LABEL[kind] || "Value"}</label>
            {kind === "switch" ? (
              <select
                id="cs-param"
                value={Number(selectedPart.data?.value) >= 0.5 ? "1" : "0"}
                onChange={(e) => onPatch?.(selectedPart.id, { value: Number(e.target.value) })}
              >
                <option value="1">Closed (1)</option>
                <option value="0">Open (0)</option>
              </select>
            ) : (
              <div className="cs-param-row">
                <input
                  id="cs-param"
                  inputMode="decimal"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onBlur={() => commitValue()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitValue();
                  }}
                />
                <select
                  aria-label="Unit"
                  value={unitId}
                  onChange={(e) => {
                    setUnitId(e.target.value);
                    commitValue(text, e.target.value);
                  }}
                >
                  {(units || []).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </section>
      ) : null}

      <section className="cs-inspector-section">
        <h3>Display</h3>
        <div className="cs-inspector-grid">
          <label htmlFor="cs-label">Label</label>
          <input
            id="cs-label"
            value={label}
            onChange={(e) => onDisplayMeta?.(selectedPart.id, { label: e.target.value })}
          />
          <span />
          <label className="cs-check">
            <input
              type="checkbox"
              checked={showValue}
              onChange={(e) => onDisplayMeta?.(selectedPart.id, { showValue: e.target.checked })}
            />
            Show value
          </label>
          <span />
          <label className="cs-check">
            <input
              type="checkbox"
              checked={showUnits}
              onChange={(e) => onDisplayMeta?.(selectedPart.id, { showUnits: e.target.checked })}
            />
            Show units
          </label>
        </div>
      </section>

      <WireUp key={selectedPart.id} part={selectedPart} nodes={nodes} onConnect={onConnect} />

      <section className="cs-inspector-advanced">
        <button type="button" className="cs-advanced-toggle" onClick={() => setAdvancedOpen((v) => !v)}>
          Advanced
          <ChevronDown size={14} style={{ transform: advancedOpen ? "rotate(180deg)" : undefined }} />
        </button>
        {advancedOpen ? (
          <div className="cs-advanced-body">
            <div className="cs-inspector-grid">
              <span>Rotation</span>
              <div className="cs-seg cs-rot-seg" role="group" aria-label="Rotation">
                {[0, 90, 180, 270].map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={Number(selectedPart.data?.rot || 0) === r ? "is-active" : undefined}
                    onClick={() => onPatch?.(selectedPart.id, { rot: r })}
                  >
                    {r}°
                  </button>
                ))}
              </div>
            </div>
            {kind === "source_v" ? (
              <p className="hint">Transient simulation applies a 0 → {Number(selectedPart.data?.value) || 0} V step.</p>
            ) : null}
            <p className="hint">Part ID {selectedPart.id}</p>
            <button type="button" className="cs-btn-tool cs-danger" onClick={() => onDelete?.(selectedPart.id)}>
              Delete component
            </button>
          </div>
        ) : null}
      </section>
    </aside>
  );
}
