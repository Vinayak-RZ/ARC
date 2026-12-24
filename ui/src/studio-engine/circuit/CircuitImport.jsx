import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { HelpDialog } from "../../components/HelpDialog.jsx";
import { CircuitWaveformPlot, traceColor } from "./CircuitWaveformPlot.jsx";
import { toDisplay } from "./circuitUnits.js";
import "./circuit-import.css";

const ACCEPT = ".asc,.cir,.net,.sp";
const MAX_LINES = 12;

async function send(file, run) {
  const query = new URLSearchParams({ name: file.name, ...(run ? { run: "true" } : {}) });
  const r = await fetch(`/api/circuit-sandbox/import?${query}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: file,
  });
  const body = await r.json();
  if (!r.ok || !body.ok) throw new Error(body.error || "Arc could not read this file.");
  return body;
}

function Lines({ items }) {
  return (
    <ul>
      {items.slice(0, MAX_LINES).map((item, i) => (
        <li key={`${item.line}-${i}`}>
          {item.line ? <span className="ci-line">Line {item.line}</span> : null} {item.message}
        </li>
      ))}
      {items.length > MAX_LINES ? <li>And {items.length - MAX_LINES} more.</li> : null}
    </ul>
  );
}

function si(row) {
  const d = toDisplay(row.unit === "A" ? "source_i" : "source_v", row.value);
  return `${d.text} ${d.unitLabel}`;
}

const VALUE_HEADING = { tran: "Highest value", ac: "Largest size", dc: "End of the sweep", op: "Value" };

/** What the file's own netlist gave, kept apart from the drawing's results in the dock. */
function OriginalRun({ run }) {
  if (!run.ok) {
    return (
      <p className="ci-error" role="alert">
        {run.error}
      </p>
    );
  }
  const shown = run.traces.filter((t) => t.defaultVisible).map((t, i) => ({ ...t, id: ["vc", "v1", "i_r1", "i_l1"][i] }));
  return (
    <section aria-label="Result of the original file">
      <h3>Run on {run.engine === "ltspice" ? "LTspice" : "ngspice"} from the original file</h3>
      {shown.length ? (
        <>
          <div className="ci-plot">
            <CircuitWaveformPlot traces={shown} tEndMs={run.t_end_ms} showPeakPill={false} />
          </div>
          <p className="ci-legend">
            {shown.map((t) => (
              <span key={t.id}>
                <i style={{ background: traceColor(t) }} aria-hidden /> {t.label}
              </span>
            ))}
          </p>
        </>
      ) : null}
      <table className="ci-table">
        <thead>
          <tr>
            <th scope="col">Signal</th>
            <th scope="col">{VALUE_HEADING[run.analysis]}</th>
          </tr>
        </thead>
        <tbody>
          {run.rows.map((row) => (
            <tr key={row.name}>
              <th scope="row">{row.name}</th>
              <td className="tabular-nums">
                {si(row)}
                {run.analysis === "ac" ? ` at ${Number(row.at.toPrecision(4))} Hz` : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * Bring in a circuit made in LTspice or ngspice. A drawing that is the same circuit opens at once;
 * otherwise a dialog says what is missing and offers the file's own netlist to run.
 * Usage: `ref.current.pick()` opens the file chooser; `onOpen(report)` puts the drawing on the canvas.
 */
export const CircuitImport = forwardRef(function CircuitImport({ onOpen }, ref) {
  const input = useRef(null);
  const file = useRef(null);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useImperativeHandle(ref, () => ({ pick: () => input.current?.click() }), []);

  function close() {
    setReport(null);
    setError("");
  }

  async function choose(ev) {
    const chosen = ev.target.files?.[0];
    ev.target.value = ""; // choosing the same file again must count as a change
    if (!chosen) return;
    file.current = chosen;
    try {
      const body = await send(chosen, false);
      if (body.complete) onOpen(body);
      else setReport(body);
    } catch (exc) {
      setError(exc instanceof TypeError ? "Could not reach Arc." : exc.message);
    }
  }

  async function runOriginal() {
    setBusy(true);
    setError("");
    try {
      const body = await send(file.current, true);
      setReport((r) => (r ? { ...r, run: body.run } : r));
    } catch (exc) {
      setError(exc instanceof TypeError ? "Could not reach Arc." : exc.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <input ref={input} type="file" accept={ACCEPT} hidden aria-label="Circuit file" data-testid="circuit-import-file" onChange={choose} />
      {report || error ? (
        <HelpDialog title={report ? `Import ${report.name}` : "Import did not work"} onClose={close} testId="circuit-import">
          {report ? (
            <>
              <p>
                {report.graph
                  ? "Arc's drawing is not exactly this circuit. What differs:"
                  : "Arc cannot draw this circuit:"}
              </p>
              <Lines items={report.issues} />
              {report.notes.length ? (
                <>
                  <h3>Lines set aside</h3>
                  <Lines items={report.notes} />
                </>
              ) : null}
              {report.run ? <OriginalRun run={report.run} /> : null}
            </>
          ) : null}
          {error ? (
            <p className="ci-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="ci-actions">
            {report?.graph ? (
              <button
                type="button"
                className="button-secondary"
                onClick={() => {
                  onOpen(report);
                  close();
                }}
              >
                Open the drawing anyway
              </button>
            ) : null}
            {report?.runnable ? (
              <button type="button" className="button-primary" disabled={busy} onClick={runOriginal}>
                {busy ? "Running…" : "Run the original file"}
              </button>
            ) : null}
            {report ? null : (
              <button type="button" className="button-primary" onClick={() => { close(); input.current?.click(); }}>
                Choose another file
              </button>
            )}
          </div>
        </HelpDialog>
      ) : null}
    </>
  );
});
