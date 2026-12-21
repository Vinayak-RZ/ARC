import { useEffect, useState } from "react";
import { currentWorkspace, describeEntry, signalsApi, useWorkspace } from "./shared.jsx";

function ago(ms) {
  if (!ms) return "";
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function openWorkspace(name) {
  const url = new URL(window.location.href);
  if (!name || name === "default") url.searchParams.delete("sw");
  else url.searchParams.set("sw", name);
  window.location.assign(url.toString());
}

/** Workspace, undo/redo, export, recent changes (who changed what) and notes, under each view. */
export function WorkspaceBar() {
  const w = useWorkspace();
  const [files, setFiles] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [spaces, setSpaces] = useState([]);

  useEffect(() => {
    if (!w?.online) return;
    fetch("/api/signals/workspaces")
      .then((r) => r.json())
      .then((d) => setSpaces(d.workspaces || []))
      .catch(() => {});
  }, [w?.online, w?.workspace]);

  if (!w || !w.online) return null;
  const label = w.viewLabel || ((v) => v);

  async function exportView() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(signalsApi("export"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ view: w.view }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      setFiles(d.files);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function submitNote(e) {
    e.preventDefault();
    const res = await w.addNote(note, w.view);
    if (res.error) setError(res.error);
    else setNote("");
  }

  function newWorkspace() {
    const title = window.prompt("Name for the new workspace", "");
    if (!title) return;
    fetch("/api/signals/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    })
      .then((r) => r.json())
      .then((d) => d.workspace && openWorkspace(d.workspace))
      .catch(() => setError("Could not create the workspace."));
  }

  const recent = [...(w.log || [])].reverse().slice(0, 6);
  const notes = (w.notes || []).filter((n) => !n.view || n.view === w.view).slice(-4);
  const ws = currentWorkspace() || "default";

  return (
    <section className="ss-workspace" aria-label="Workspace">
      <div className="ss-history" role="group" aria-label="History">
        <button type="button" className="ss-button" onClick={w.undo} disabled={!w.can_undo} title="Undo (Ctrl+Z)" aria-keyshortcuts="Control+Z">
          Undo
        </button>
        <button
          type="button"
          className="ss-button"
          onClick={w.redo}
          disabled={!w.can_redo}
          title="Redo (Ctrl+Shift+Z or Ctrl+Y)"
          aria-keyshortcuts="Control+Shift+Z Control+Y"
        >
          Redo
        </button>
        <button type="button" className="ss-button ss-export" onClick={exportView} disabled={busy} data-testid="signals-export">
          {busy ? "Exporting…" : "Export"}
        </button>
      </div>
      {files ? (
        <p className="ss-export-files" data-testid="signals-export-files">
          {files.map((f) => (
            <a key={f} href={signalsApi(`export/${f}`)} download>
              {f}
            </a>
          ))}
        </p>
      ) : null}
      <label className="ss-row ss-workspace-pick">
        <span>Workspace</span>
        <select value={ws} onChange={(e) => openWorkspace(e.target.value)} aria-label="Workspace">
          {[{ workspace: "default", title: "Default workspace" }, ...spaces.filter((s) => s.workspace !== "default")]
            .concat(spaces.some((s) => s.workspace === ws) || ws === "default" ? [] : [{ workspace: ws, title: w.title || ws }])
            .map((s) => (
              <option key={s.workspace} value={s.workspace}>
                {s.title || s.workspace}
              </option>
            ))}
        </select>
        <button type="button" className="ss-button" onClick={newWorkspace}>
          New
        </button>
      </label>
      {recent.length ? (
        <details className="ss-recent">
          <summary>Recent changes</summary>
          <ul data-testid="signals-recent">
            {recent.map((e) => (
              <li key={`${e.revision}-${e.op}`}>
                <span className={`ss-author is-${e.author}`}>{e.author === "agent" ? "Agent" : "You"}</span> {describeEntry(e, label)}
                <span className="ss-when"> · {ago(e.at_ms)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <form className="ss-notes" onSubmit={submitNote} aria-label="Notes">
        {notes.length ? (
          <ul data-testid="signals-notes">
            {notes.map((n) => (
              <li key={n.at_ms}>
                <span className={`ss-author is-${n.author}`}>{n.author === "agent" ? "Agent" : "You"}</span> {n.text}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="ss-row">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note to this view" aria-label="Add a note" maxLength={2000} />
          <button type="submit" className="ss-button" disabled={!note.trim()}>
            Add
          </button>
        </div>
      </form>
      {error ? (
        <p className="ss-field-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
