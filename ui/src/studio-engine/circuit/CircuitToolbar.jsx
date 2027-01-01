import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, MousePointer2, Plus, Redo2, Spline, Undo2 } from "lucide-react";
import { PARTS } from "../../slots/canvas/graph.js";

const ADD_GROUPS = [
  { name: "Passives", types: ["resistor", "lamp", "capacitor", "inductor"] },
  { name: "Sources", types: ["source_v", "source_i"] },
  { name: "Devices", types: ["switch", "diode"] },
  { name: "Reference", types: ["ground"] },
];

export function CircuitToolbar({
  toolMode,
  onToolMode,
  onAdd,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onFit,
  presets,
  presetId,
  onPreset,
  disabled,
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const addRef = useRef(null);
  const menuRef = useRef(null);
  const btnRef = useRef(null);

  useLayoutEffect(() => {
    if (!addOpen || !btnRef.current) return undefined;
    function place() {
      const r = btnRef.current.getBoundingClientRect();
      setMenuPos({ top: r.bottom + 4, left: r.left });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [addOpen]);

  useEffect(() => {
    if (!addOpen) return undefined;
    function onDoc(e) {
      const t = e.target;
      if (addRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setAddOpen(false);
    }
    function onKey(e) {
      if (e.key === "Escape") setAddOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [addOpen]);

  return (
    <div className="cs-toolbar" aria-label="Circuit toolbar">
      <div className="cs-add-wrap" ref={addRef}>
        <button
          ref={btnRef}
          type="button"
          className="cs-btn-tool"
          disabled={disabled}
          aria-expanded={addOpen}
          aria-haspopup="menu"
          onClick={() => setAddOpen((v) => !v)}
        >
          <Plus size={14} strokeWidth={1.75} aria-hidden />
          <span>Add<span className="cs-wide"> component</span></span>
        </button>
        {addOpen
          ? createPortal(
              <div
                ref={menuRef}
                className="cs-add-menu cs-add-menu-portal"
                role="menu"
                style={{ top: menuPos.top, left: menuPos.left }}
              >
                {ADD_GROUPS.map((group) => (
                  <div key={group.name} className="cs-add-group">
                    <p className="cs-add-label">{group.name}</p>
                    {group.types.map((type) => {
                      const part = type === "lamp" ? { label: "Lamp" } : PARTS.find((p) => p.type === type);
                      if (!part) return null;
                      return (
                        <button
                          key={type}
                          type="button"
                          role="menuitem"
                          disabled={disabled}
                          onClick={() => {
                            onAdd(type);
                            setAddOpen(false);
                          }}
                        >
                          {part.label}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>,
              document.body,
            )
          : null}
      </div>

      <div className="cs-seg" role="group" aria-label="Edit mode">
        <button
          type="button"
          className={toolMode === "select" ? "is-active" : undefined}
          aria-pressed={toolMode === "select"}
          disabled={disabled}
          onClick={() => onToolMode("select")}
        >
          <MousePointer2 size={14} strokeWidth={1.75} aria-hidden />
          Select
        </button>
        <button
          type="button"
          className={toolMode === "wire" ? "is-active" : undefined}
          aria-pressed={toolMode === "wire"}
          disabled={disabled}
          onClick={() => onToolMode("wire")}
        >
          <Spline size={14} strokeWidth={1.75} aria-hidden />
          Wire
        </button>
      </div>

      <div className="cs-seg" role="group" aria-label="History">
        <button type="button" title="Undo (Ctrl+Z)" disabled={disabled || !canUndo} onClick={onUndo} aria-label="Undo">
          <Undo2 size={14} strokeWidth={1.75} aria-hidden />
        </button>
        <button type="button" title="Redo (Ctrl+Y)" disabled={disabled || !canRedo} onClick={onRedo} aria-label="Redo">
          <Redo2 size={14} strokeWidth={1.75} aria-hidden />
        </button>
      </div>

      <button type="button" className="cs-btn-tool cs-wide" disabled={disabled} onClick={onFit}>
        <Maximize2 size={14} strokeWidth={1.75} aria-hidden />
        Fit
      </button>

      <div className="cs-preset-wrap">
        <label htmlFor="cs-preset">Preset</label>
        <select
          id="cs-preset"
          aria-label="Preset"
          value={presetId || ""}
          disabled={disabled}
          onChange={(e) => onPreset(e.target.value)}
        >
          {presetId ? null : <option value="">None</option>}
          {(presets || []).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
          <option value="__clear__">Clear canvas</option>
        </select>
      </div>
    </div>
  );
}
