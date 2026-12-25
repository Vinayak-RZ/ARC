import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileCheck2, FileText, Folder, FolderOpen, NotebookText, X } from "lucide-react";
import { PageHeader } from "../components/PageHeader.jsx";
import { MascotState } from "../components/MascotState.jsx";
import { useLayout } from "../store.js";
import { relativeTime } from "../units/format.js";
import { SendPanel } from "../workspaces/SendPanel.jsx";
import { pickFolder, workspaces } from "../workspaces/desktop.js";
import "../workspaces/workspaces.css";

const PdfReader = lazy(() => import("../workspaces/PdfReader.jsx").then((m) => ({ default: m.PdfReader })));
// ponytail: polling, not OS file events. It also works on network and synced folders; 2 s is quick enough to read as live.
const REFRESH_MS = 2000;
const FILTERS = [
  { id: "all", label: "All", kinds: ["pdf", "note", "result", "sidecar"] },
  { id: "pdf", label: "PDFs", kinds: ["pdf"] },
  { id: "note", label: "Notes", kinds: ["note"] },
  { id: "arc", label: "Arc results", kinds: ["result", "sidecar"] },
];
const ICONS = { pdf: FileText, note: NotebookText, result: FileCheck2, sidecar: FileCheck2 };

/** A new version of the file makes a new loader, so the reader shows the change. */
function WorkspacePdf({ workspaceId, path, version, ...reader }) {
  const load = useCallback(() => workspaces.bytes(workspaceId, path), [workspaceId, path, version]);
  return <PdfReader load={load} {...reader} />;
}

function TextFile({ workspaceId, file }) {
  const [text, setText] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    setError("");
    workspaces.text(workspaceId, file.path).then(
      (t) => !cancelled && setText(t),
      (exc) => !cancelled && setError(exc.message),
    );
    return () => {
      cancelled = true;
    };
  }, [workspaceId, file.path, file.modified_at]);
  if (error) return <p className="rv-empty" role="alert">{error}</p>;
  return <pre className="ws-textfile" tabIndex={0} aria-label={file.name}>{text}</pre>;
}

function Recents({ onOpen, onPick, error }) {
  const [rows, setRows] = useState(null);
  const [loadError, setLoadError] = useState("");
  const load = () => workspaces.recent().then(setRows, (exc) => setLoadError(exc.message));
  useEffect(() => {
    load();
  }, []);
  const problem = error || loadError;
  return (
    <div className="page-column workspaces-page">
      <div className="bc-page-stage" data-subject="measure">
        <div className="bc-page-stage-in">
          <h1 className="bc-page-stage-title">Workspaces.</h1>
          <p className="bc-page-stage-lede">Open a course or project folder. Your files stay where they are.</p>
          {rows?.length ? (
            <div>
              <button type="button" className="bc-btn is-white" onClick={onPick}>
                <FolderOpen size={16} aria-hidden /> Open a folder
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {problem ? <p className="error-text" role="alert">{problem}</p> : null}
      {rows && !rows.length ? (
        <MascotState
          kind="empty"
          title="No workspaces yet"
          message="Pick a folder with your PDFs and notes. Arc reads them there and saves results beside them."
          actionLabel="Open a folder"
          onAction={onPick}
        />
      ) : null}
      {rows?.length ? (
        <section className="rv-panel" aria-label="Recent workspaces">
          <ul className="rv-rows">
            {rows.map((w) => (
              <li key={w.id} className="ws-recent">
                <button type="button" className="rv-row" disabled={!w.available} onClick={() => onOpen(w)}>
                  <Folder size={18} strokeWidth={1.5} className="rv-row-icon" aria-hidden />
                  <span className="rv-row-main">
                    <span className="rv-row-title">{w.name}</span>
                    <span className="rv-row-meta">{w.available ? w.path : `Not found: ${w.path}`}</span>
                  </span>
                  <span className="rv-row-meta">{relativeTime(w.opened_at)}</span>
                </button>
                <button
                  type="button"
                  className="ws-icon"
                  title="Remove from this list. The folder is not deleted."
                  aria-label={`Remove ${w.name} from this list`}
                  onClick={() => workspaces.forget(w.id).then(load, (exc) => setLoadError(exc.message))}
                >
                  <X size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function OpenWorkspace({ workspace, onClose, onPick, onNavigate, error }) {
  const setOpen = useLayout((s) => s.setOpenWorkspace);
  const setStudioPrefill = useLayout((s) => s.setStudioPrefill);
  const { path, page = 1 } = workspace;
  const [listing, setListing] = useState(null);
  const [listError, setListError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [selection, setSelection] = useState(null);
  const revision = useRef("");

  const refresh = useCallback(async () => {
    try {
      const next = await workspaces.files(workspace.id, revision.current);
      setListError("");
      if (next.unchanged) return;
      revision.current = next.revision;
      setListing(next);
    } catch (exc) {
      setListError(exc.message);
    }
  }, [workspace.id]);

  useEffect(() => {
    let timer;
    let stopped = false;
    async function tick() {
      if (!document.hidden) await refresh();
      if (!stopped) timer = setTimeout(tick, REFRESH_MS);
    }
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [refresh]);

  const files = listing?.files || [];
  const file = files.find((f) => f.path === path);
  const sidecar = files.find((f) => f.path === `${path}.arc.json`);
  const shown = useMemo(() => {
    const kinds = FILTERS.find((f) => f.id === filter).kinds;
    const q = query.trim().toLowerCase();
    return files.filter((f) => kinds.includes(f.kind) && (!q || `${f.name} ${f.path}`.toLowerCase().includes(q)));
  }, [files, filter, query]);

  const openFile = (next) => {
    setSelection(null);
    setOpen({ ...workspace, path: next, page: 1 });
  };
  const setPage = useCallback((n) => setOpen({ ...workspace, page: n }), [setOpen, workspace]);

  return (
    <div className="page-column workspaces-page is-open">
      <div className="bc-page-stage bc-page-stage-tight" data-subject="measure">
        <div className="bc-page-stage-in">
          <h1 className="bc-page-stage-title">{workspace.name}</h1>
        </div>
      </div>
      <PageHeader title={`Workspaces: ${workspace.name}`} />
      <div className="rv-toolbar">
        <div className="rv-search">
          <input className="rv-field" type="search" placeholder="Search files" aria-label="Search files" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="rv-segmented" role="group" aria-label="File type">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label} <span className="rv-count">{files.filter((x) => f.kinds.includes(x.kind)).length}</span>
            </button>
          ))}
        </div>
        <span className="ws-path" title={workspace.path_on_disk}>{workspace.path_on_disk}</span>
        <button type="button" className="button-secondary rv-btn rv-toolbar-end" onClick={onClose}>All workspaces</button>
        <button type="button" className="button-secondary rv-btn" onClick={onPick}>Open a folder</button>
      </div>
      {error || listError ? <p className="error-text" role="alert">{error || listError}</p> : null}
      {listing?.truncated ? <p className="ws-hint">This folder is very large, so the list is cut short. Open a smaller folder to see everything.</p> : null}
      <div className={`ws-grid${file?.kind === "pdf" ? " has-pdf" : ""}`}>
        <nav className="rv-panel ws-files" aria-label="Files">
          {listing && !shown.length ? <p className="ws-hint">{files.length ? "No files match." : "No PDFs or notes in this folder yet. Add one and it appears here."}</p> : null}
          <ul className="rv-rows is-tight">
            {shown.map((f) => {
              const Icon = ICONS[f.kind];
              return (
                <li key={f.path}>
                  <button type="button" className="rv-row" title={f.path} aria-current={f.path === path ? "true" : undefined} onClick={() => openFile(f.path)}>
                    <Icon size={16} strokeWidth={1.5} className="rv-row-icon" aria-hidden />
                    <span className="rv-row-main">
                      <span className="ws-file-name">{f.name}</span>
                      <span className="rv-row-meta">
                        {f.kind !== "result" && f.folder ? `${f.folder} · ` : ""}
                        {relativeTime(f.modified_at)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        <section className="ws-view" aria-label="Open file">
          {!path ? <p className="rv-empty">Choose a file to open it here.</p> : null}
          {path && listing && !file ? <p className="rv-empty">This file is no longer in the folder.</p> : null}
          {file?.kind === "pdf" ? (
            <Suspense fallback={<p className="rv-empty">Opening PDF…</p>}>
              <WorkspacePdf key={path} workspaceId={workspace.id} path={path} version={file.modified_at} page={page} onPage={setPage} onSelect={setSelection} />
            </Suspense>
          ) : null}
          {file && file.kind !== "pdf" ? <TextFile key={path} workspaceId={workspace.id} file={file} /> : null}
        </section>
        {file?.kind === "pdf" ? (
          <SendPanel
            key={`send:${path}`}
            workspaceId={workspace.id}
            path={path}
            version={sidecar?.modified_at}
            selection={selection}
            onPage={setPage}
            onSaved={refresh}
            onOpenStudio={(target) => {
              setStudioPrefill({ kind: target.ref, values: target.params });
              onNavigate({ view: "studio", tab: target.ref });
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

export function WorkspacesPage({ onNavigate }) {
  const open = useLayout((s) => s.openWorkspace);
  const setOpen = useLayout((s) => s.setOpenWorkspace);
  const [error, setError] = useState("");

  async function bind(folder) {
    if (!folder) return;
    setError("");
    try {
      const w = await workspaces.bind(folder);
      setOpen({ id: w.id, name: w.name, path_on_disk: w.path });
    } catch (exc) {
      setError(exc.message);
    }
  }
  const pick = () => pickFolder().then(bind, () => setError("The folder picker did not open. Try again."));

  if (!open) return <Recents onOpen={(w) => bind(w.path)} onPick={pick} error={error} />;
  return <OpenWorkspace key={open.id} workspace={open} onClose={() => setOpen(null)} onPick={pick} onNavigate={onNavigate} error={error} />;
}
