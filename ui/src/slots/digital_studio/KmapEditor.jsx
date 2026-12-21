import { Fragment, useMemo } from "react";
import { cellIndex, grayCodes, kmapAxes } from "./utils.js";

/** Standalone truth table + K-map for a single function; cells toggle 0 / 1 / X. */
export function KmapEditor({ diagram, onToggle, onMinimize, onBuild, result }) {
  const n = diagram?.combinational?.n_vars || 3;
  const mt = useMemo(() => new Set(diagram?.combinational?.minterms || []), [diagram]);
  const dc = useMemo(() => new Set(diagram?.combinational?.dont_cares || []), [diagram]);
  const { rowBits, colBits } = kmapAxes(n);
  const rows = grayCodes(rowBits);
  const cols = grayCodes(colBits);
  const names = diagram?.combinational?.var_names || ["A", "B", "C", "D", "E", "F"].slice(0, n);
  const val = (i) => (mt.has(i) ? "1" : dc.has(i) ? "X" : "0");
  const key = (i) => (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      onToggle(i);
    }
  };
  return (
    <div className="ds-kmap-view" data-testid="kmap-editor">
      <div className="ds-scroll ds-kmap-truth">
        <table className="ds-table ds-table-compact">
          <thead>
            <tr>
              <th>m</th>
              <th>{names.slice(0, n).join("")}</th>
              <th>F</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 2 ** n }, (_, i) => (
              <tr key={i}>
                <td>{i}</td>
                <td>{i.toString(2).padStart(n, "0")}</td>
                <td className="ds-cell-btn" tabIndex={0} onClick={() => onToggle(i)} onKeyDown={key(i)}>
                  {val(i)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ds-kmap-side">
        <div className="ds-kmap" style={{ gridTemplateColumns: `auto repeat(${cols.length}, 44px)` }}>
          <div className="hint ds-kmap-corner">
            {names.slice(0, rowBits).join("")}\{names.slice(rowBits, n).join("")}
          </div>
          {cols.map((c) => (
            <div key={c} className="hint ds-kmap-axis">
              {c}
            </div>
          ))}
          {rows.map((r) => (
            <Fragment key={r}>
              <div className="hint ds-kmap-axis">{r}</div>
              {cols.map((c) => {
                const i = cellIndex(r, c);
                const v = val(i);
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={`m${i} = ${v}`}
                    className={`ds-kmap-cell${v === "1" ? " is-one" : ""}${v === "X" ? " is-x" : ""}`}
                    onClick={() => onToggle(i)}
                  >
                    {v}
                  </button>
                );
              })}
            </Fragment>
          ))}
        </div>
        <div className="ds-kmap-actions">
          <button type="button" className="cs-btn cs-btn-secondary" onClick={onMinimize}>
            Minimize
          </button>
          <button type="button" className="cs-btn cs-btn-secondary" onClick={onBuild}>
            Build gates from K-map
          </button>
        </div>
        <p className="ds-kmap-result">
          {result?.sop ? (
            <>
              F = <span className="ds-sop">{result.sop}</span> · {result.literal_count} literals
            </>
          ) : (
            <span className="hint">Click cells to paint 1 / X, then Minimize.</span>
          )}
        </p>
      </div>
    </div>
  );
}
