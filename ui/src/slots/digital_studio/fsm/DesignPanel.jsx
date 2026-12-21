import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { HelpButton } from "../../../components/HelpButton.jsx";
import { HELP } from "../help.js";
import { Tex } from "../../control_studio/Tex.jsx";
import { StatusChip } from "../logic/StatusChip.jsx";
import { cellIndex, grayCodes, kmapAxes } from "../utils.js";

const ENCODINGS = [
  ["binary", "Binary"],
  ["gray", "Gray"],
  ["one_hot", "One-hot"],
];

/** Small read-only K-map for one equation. Variables are MSB first, rows take the first ones. */
function MiniKmap({ eq }) {
  const n = eq.vars.length;
  if (n < 2 || n > 6) return null;
  const { rowBits, colBits } = kmapAxes(n);
  const rows = grayCodes(rowBits);
  const cols = grayCodes(colBits);
  const mt = new Set(eq.minterms || []);
  const dc = new Set(eq.dont_cares || []);
  const rowVars = eq.vars.slice(0, rowBits).join("");
  const colVars = eq.vars.slice(rowBits).join("");
  return (
    <div className="ds-minik" role="img" aria-label={`K-map for ${eq.target}`} style={{ gridTemplateColumns: `auto repeat(${cols.length}, 24px)` }}>
      <span className="ds-minik-corner">
        {rowVars}\{colVars}
      </span>
      {cols.map((c) => (
        <span key={c} className="ds-minik-h">
          {c}
        </span>
      ))}
      {rows.map((r) => (
        <MiniRow key={r} r={r} cols={cols} mt={mt} dc={dc} />
      ))}
    </div>
  );
}

function MiniRow({ r, cols, mt, dc }) {
  return (
    <>
      <span className="ds-minik-h">{r}</span>
      {cols.map((c) => {
        const i = cellIndex(r, c);
        const v = mt.has(i) ? "1" : dc.has(i) ? "X" : "0";
        return (
          <span key={c} className={`ds-minik-c${v === "1" ? " is-one" : ""}${v === "X" ? " is-x" : ""}`}>
            {v}
          </span>
        );
      })}
    </>
  );
}

function Equation({ eq, failing }) {
  const [open, setOpen] = useState(false);
  const canMap = eq.vars.length >= 2 && eq.vars.length <= 6;
  return (
    <li className={`ds-eq${failing ? " is-failing" : ""}`} data-testid={`eq-${eq.target}`} data-failing={failing ? "1" : undefined}>
      <div className="ds-eq-row">
        <span className="ds-eq-tex">
          <Tex tex={eq.latex} plain={`${eq.target} = ${eq.sop}`} />
        </span>
        {canMap ? (
          <button
            type="button"
            className={`ds-eq-toggle${open ? " is-open" : ""}`}
            aria-expanded={open}
            aria-label={`K-map for ${eq.target}`}
            title="Show the K-map"
            onClick={() => setOpen((o) => !o)}
          >
            <ChevronRight size={14} strokeWidth={1.75} aria-hidden />
            <span>K-map</span>
          </button>
        ) : null}
      </div>
      {open ? <MiniKmap eq={eq} /> : null}
    </li>
  );
}

export function DesignPanel({ design, encoding, onEncoding, failing }) {
  const { data, error, loading } = design;
  const checks = data?.checks || [];
  const status = loading && !data ? "Checking" : data?.ok && data.unchecked === false ? "Verified" : data ? "Unchecked" : "Idle";
  const nextEq = (data?.equations || []).filter((e) => e.kind === "next_state");
  const outEq = (data?.equations || []).filter((e) => e.kind === "output");
  const checkText = checks.map((c) => (typeof c === "string" ? c : `${c.ok ? "ok" : "fail"}: ${c.detail || c.id}`)).join("\n");
  return (
    <div className="ds-panel-body ds-design">
      <div className="ds-panel-tools">
        <div className="ds-seg" role="group" aria-label="State encoding">
          {ENCODINGS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={encoding === id} className={encoding === id ? "is-active" : ""} onClick={() => onEncoding(id)}>
              {label}
            </button>
          ))}
        </div>
        {status !== "Idle" ? <StatusChip status={status} testId="design-status" title={checkText || "Equations checked against the state table"} /> : null}
        <HelpButton topic={HELP["fsm.design"]} label="How the design is derived" />
      </div>

      {error && !data ? (
        <p className="hint ds-panel-empty" role="status" data-testid="design-error">
          Minimised equations are not available yet. {error}
        </p>
      ) : null}
      {!data && !error ? <p className="hint ds-panel-empty">Working out the equations...</p> : null}

      {data ? (
        <div className={`ds-scroll${loading ? " is-refreshing" : ""}`}>
          <div className="ds-assign" aria-label="State assignment">
            {Object.entries(data.encoding?.codes || {}).map(([s, c]) => (
              <span key={s} className="ds-assign-item">
                {s}
                <span className="ds-code">{c}</span>
              </span>
            ))}
          </div>
          {data.equations?.length ? (
            <>
              {nextEq.length ? <h4 className="ds-eq-head">Next state (D flip-flops)</h4> : null}
              <ul className="ds-eq-list">
                {nextEq.map((e) => (
                  <Equation key={e.target} eq={e} failing={failing?.has(e.target)} />
                ))}
              </ul>
              {outEq.length ? <h4 className="ds-eq-head">Output</h4> : null}
              <ul className="ds-eq-list">
                {outEq.map((e) => (
                  <Equation key={e.target} eq={e} failing={failing?.has(e.target)} />
                ))}
              </ul>
            </>
          ) : (
            <p className="hint" data-testid="design-note">
              {checks.map((c) => c.detail).filter(Boolean).join(" ") || "No equations for this machine."}
            </p>
          )}
          {data.cost ? (
            <p className="ds-cost" data-testid="design-cost">
              {data.cost.flip_flops} flip-flop{data.cost.flip_flops === 1 ? "" : "s"} · {data.cost.literals} literals · about {data.cost.gates_estimate} gates
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
