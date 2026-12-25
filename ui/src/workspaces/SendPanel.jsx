import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { workspaces } from "./desktop.js";

function formatResult({ value, unit }) {
  return value == null ? "No value" : `${Number(value.toPrecision(6))} ${unit}`.trim();
}

function Badge({ unchecked }) {
  return <span className={`status-badge ${unchecked ? "unchecked" : "checked"}`}>{unchecked ? "Unchecked" : "Verified"}</span>;
}

function Entry({ entry, onPage, onOpenStudio }) {
  const { selection, target, result, step } = entry;
  return (
    <li className="ws-entry">
      <div className="ws-entry-head">
        <strong>{target.title}</strong>
        <Badge unchecked={result.unchecked} />
      </div>
      <p className="ws-entry-value">
        {result.label}: <strong>{formatResult(result)}</strong>
      </p>
      {step ? (
        <p className="ws-entry-step">
          Your answer {step.answer}: {step.message}
        </p>
      ) : null}
      {selection.text ? <blockquote>{selection.text}</blockquote> : null}
      <div className="ws-entry-actions">
        <button type="button" className="rv-link" onClick={() => onPage(selection.page)}>
          Page {selection.page}
        </button>
        {target.kind === "studio" ? (
          <button type="button" className="rv-link" onClick={() => onOpenStudio(target)}>
            Open in studio <ArrowRight size={14} aria-hidden />
          </button>
        ) : null}
      </div>
    </li>
  );
}

/** The selection, what to run on it, the values to confirm, and every saved result for this PDF. */
export function SendPanel({ workspaceId, path, version, selection, onPage, onOpenStudio, onSaved }) {
  const [targets, setTargets] = useState([]);
  const [suggested, setSuggested] = useState({});
  const [targetId, setTargetId] = useState("");
  const [values, setValues] = useState({});
  const [answer, setAnswer] = useState("");
  const [rights, setRights] = useState(false);
  const [entries, setEntries] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const target = useMemo(() => targets.find((t) => t.id === targetId), [targets, targetId]);

  useEffect(() => {
    workspaces.targets().then(setTargets, (exc) => setError(exc.message));
  }, []);

  useEffect(() => {
    let cancelled = false;
    workspaces.sidecar(workspaceId, path).then(
      (d) => !cancelled && setEntries([...d.entries].reverse()),
      (exc) => !cancelled && setError(exc.message),
    );
    return () => {
      cancelled = true;
    };
  }, [workspaceId, path, version]);

  function choose(id, from = suggested) {
    setTargetId(id);
    setAnswer("");
    setValues(Object.fromEntries(Object.entries(from[id] || {}).map(([k, v]) => [k, String(v)])));
  }

  useEffect(() => {
    if (!selection) return undefined;
    let cancelled = false;
    setError("");
    workspaces.suggest(selection.text).then(
      (d) => {
        if (cancelled) return;
        setSuggested(d.values);
        choose(d.target || "", d.values);
      },
      (exc) => !cancelled && setError(exc.message),
    );
    return () => {
      cancelled = true;
    };
  }, [selection]);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { image, ...where } = selection;
      const entry = await workspaces.send(workspaceId, { path, target: targetId, values, selection: where, image, answer, rights });
      setEntries((list) => [entry, ...list]);
      onSaved();
    } catch (exc) {
      setError(exc.message);
    } finally {
      setBusy(false);
    }
  }

  const group = (kind) => targets.filter((t) => t.kind === kind);
  return (
    <aside className="ws-send" aria-label="Send to Arc">
      <section className="rv-panel">
        <div className="rv-panel-head">
          <h2>Send to Arc</h2>
          {selection ? <span className="rv-count">Page {selection.page}</span> : null}
        </div>
        {!selection ? (
          <p className="ws-hint">Select text on the page, or use Select a region for a figure or a scan.</p>
        ) : (
          <form className="ws-form" onSubmit={submit}>
            {selection.image ? <img className="ws-crop" src={selection.image} alt="Selected region" /> : null}
            {selection.text ? (
              <blockquote data-testid="passage">{selection.text}</blockquote>
            ) : (
              <p className="ws-hint">No text in this region. Read the values from the picture and type them below.</p>
            )}
            <label className="ws-field">
              <span>Solve with</span>
              <select className="rv-field rv-select" value={targetId} onChange={(e) => choose(e.target.value)} required>
                <option value="">Choose what to run</option>
                <optgroup label="Recipes">
                  {group("recipe").map((t) => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </optgroup>
                <optgroup label="Studios">
                  {group("studio").map((t) => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </optgroup>
              </select>
            </label>
            {target ? (
              <>
                <fieldset className="ws-values">
                  <legend>Check these values against the page</legend>
                  {target.fields.map((f) => (
                    <label key={f.key} className="ws-field">
                      <span>{f.unit ? `${f.label} (${f.unit})` : f.label}</span>
                      <input
                        className="rv-field"
                        value={values[f.key] || ""}
                        placeholder="Not found in the passage"
                        onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                        required
                      />
                    </label>
                  ))}
                </fieldset>
                <label className="ws-field">
                  <span>
                    Check your answer: {target.result_label}
                    {target.unit ? ` (${target.unit})` : ""}, optional
                  </span>
                  <input className="rv-field" inputMode="decimal" value={answer} onChange={(e) => setAnswer(e.target.value)} />
                </label>
              </>
            ) : null}
            <label className="ws-rights">
              <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} required />
              <span>I have the right to use this file.</span>
            </label>
            {error ? <p className="error-text" role="alert">{error}</p> : null}
            <button type="submit" className="button-primary rv-btn" disabled={busy || !target || !rights}>
              {busy ? "Running…" : answer.trim() ? "Check this step" : "Solve this"}
            </button>
          </form>
        )}
        {!selection && error ? <p className="error-text" role="alert">{error}</p> : null}
      </section>
      <section className="rv-panel" aria-label="Results for this PDF">
        <div className="rv-panel-head">
          <h2>Results for this PDF</h2>
          <span className="rv-count">{entries.length}</span>
        </div>
        {entries.length ? (
          <ul className="ws-entries">
            {entries.map((e) => (
              <Entry key={e.id} entry={e} onPage={onPage} onOpenStudio={onOpenStudio} />
            ))}
          </ul>
        ) : (
          <p className="ws-hint">Nothing yet. Results are saved next to the PDF. The PDF is never changed.</p>
        )}
      </section>
    </aside>
  );
}
