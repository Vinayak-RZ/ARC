import { useState } from "react";
import { DraftInput } from "../DraftInput.jsx";
import { buildStateTable } from "./stateTable.js";

/**
 * Present-state / next-state table. Rows are states (with their code), columns are input values;
 * Moore adds an Output column, Mealy shows "next / output" in each cell. The List view keeps the
 * per-transition rows, where the next state is editable.
 */
export function StateTable({
  diagram,
  codes,
  activeState,
  taken,
  onSelectState,
  onEditCell,
  outputNames,
}) {
  const [mode, setMode] = useState("table");
  const t = buildStateTable(diagram);
  const rows = diagram?.transition_table?.rows || [];
  return (
    <div className="ds-st">
      <div className="ds-panel-tools">
        <div className="ds-seg" role="group" aria-label="State table view">
          {[
            ["table", "Table"],
            ["list", "List"],
          ].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={mode === id} className={mode === id ? "is-active" : ""} onClick={() => setMode(id)}>
              {label}
            </button>
          ))}
        </div>
        <span className="ds-panel-note">{t.mealy ? "next / output" : `output ${outputNames.join("")}`}</span>
      </div>
      {mode === "table" ? (
        <div className="tb-scroll" tabIndex={0} role="group" aria-label="State table rows">
          <table className="ds-table ds-table-compact ds-state-table" data-testid="state-table">
            <thead>
              <tr>
                <th className="is-left">State</th>
                {t.tokens.map((tk) => (
                  <th key={tk}>{t.header(tk)}</th>
                ))}
                {t.mealy ? null : <th>{outputNames.join("")}</th>}
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r) => {
                const cur = activeState === r.id;
                return (
                  <tr key={r.id} className={cur ? "is-current" : ""} aria-current={cur ? "step" : undefined} onClick={() => onSelectState?.(r.id)}>
                    <td className="is-left">
                      <span className="ds-st-name">{r.label}</span>
                      {r.initial ? <span className="ds-st-init" title="Initial state">start</span> : null}
                      {codes?.[r.id] ? <span className="ds-code">{codes[r.id]}</span> : null}
                    </td>
                    {r.cells.map((c, i) => {
                      const hit = taken && String(taken.state) === r.id && String(taken.input) === t.tokens[i];
                      return (
                        <td key={t.tokens[i]} className={hit ? "is-taken" : ""}>
                          {c ? (t.mealy ? `${c.next} / ${c.output ?? "\u2014"}` : c.next) : "\u2014"}
                        </td>
                      );
                    })}
                    {t.mealy ? null : <td>{r.output ?? "\u2014"}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="tb-scroll" tabIndex={0} role="group" aria-label="State table rows">
          <table className="ds-table ds-table-compact">
            <thead>
              <tr>
                <th>State</th>
                <th>Input</th>
                <th>Next</th>
                <th>Output</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => {
                const hit = taken && String(taken.state) === String(row.state) && String(taken.input) === String(row.input);
                return (
                  <tr key={`${row.state}-${row.input}-${i}`} className={hit ? "is-current" : ""} aria-current={hit ? "step" : undefined}>
                    <td>{row.state}</td>
                    <td>{row.input}</td>
                    <td>
                      <DraftInput
                        className="ds-table-input"
                        aria-label={`Next state for ${row.state} / ${row.input}`}
                        value={row.next || ""}
                        onText={(next) => onEditCell(i, "next", next)}
                      />
                    </td>
                    <td>{row.output ?? "\u2014"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
