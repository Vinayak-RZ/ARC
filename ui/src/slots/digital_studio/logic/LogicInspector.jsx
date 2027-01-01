import { useEffect, useState } from "react";
import { Sym } from "../../../components/rich.jsx";
import { GATE_TYPES, changeGateType } from "./logicModel.js";

export function LogicInspector({ selected, onChange, onDelete }) {
  const [tpd, setTpd] = useState("");
  const gate = selected?.kind === "gate" ? selected.node : null;
  useEffect(() => {
    if (gate) setTpd(String(gate.tpd_ns ?? ""));
  }, [gate?.id, gate?.tpd_ns]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!selected) return null;
  return (
    <section className="studio-palette-section ds-inspector" data-testid="logic-inspector">
      <h4 className="studio-palette-section-label">
        {selected.kind === "gate" ? "Gate" : selected.kind === "input" ? "Input" : "Output"} {selected.node.id}
      </h4>
      {gate ? (
        <>
          <label className="ds-inspector-field">
            Type
            <select
              aria-label="Gate type"
              value={gate.type}
              onChange={(e) => onChange(changeGateType(gate, e.target.value))}
            >
              {GATE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="ds-inspector-field">
            <span>Delay <Sym k="tpd" /> (ns)</span>
            <input
              type="number"
              aria-label="Gate delay tpd_ns"
              min="0.1"
              max="1000"
              step="0.5"
              value={tpd}
              onChange={(e) => {
                setTpd(e.target.value);
                const v = Number(e.target.value);
                if (e.target.value !== "" && v > 0 && v <= 1000) onChange({ ...gate, tpd_ns: v });
              }}
            />
          </label>
        </>
      ) : null}
      <button type="button" className="cs-btn cs-btn-secondary" onClick={onDelete}>
        Delete {selected.kind}
      </button>
    </section>
  );
}
