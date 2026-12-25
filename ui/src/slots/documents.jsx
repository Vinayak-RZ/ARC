import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, FileText, FileUp, Search, X } from "lucide-react";
import { packLabel } from "../lib/packLabels.js";
import { documentsFrom, excerpt, fileProblem, titleFrom } from "./documents.js";
import "../workspaces/workspaces.css";
import "./documents.css";

const PdfReader = lazy(() => import("../workspaces/PdfReader.jsx").then((m) => ({ default: m.PdfReader })));

const SUBJECTS = ["circuits", "signals", "electronics", "machines", "power", "control", "power_electronics", "measurements", "em", "maths"];
const KINDS = [
  { id: "unknown", label: "Class notes" },
  { id: "commercial-byo", label: "Textbook" },
  { id: "CC-BY", label: "Free to share" },
];
const subjectLabel = (id) => ({ em: "Electromagnetics", maths: "Maths" })[id] || packLabel(id) || "No subject";
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

async function upload(file, subject, kind) {
  const params = new URLSearchParams({
    rights: "true",
    filename: file.name,
    book_id: file.name.replace(/\.[^.]+$/, ""),
    domain_tag: subject,
    licence_tag: kind,
  });
  const r = await fetch(`/api/rag/upload?${params}`, { method: "POST", body: file });
  if (r.ok) return "";
  const body = await r.json().catch(() => ({}));
  return body.error || "Arc could not read this file.";
}

async function fetchFile(key) {
  const r = await fetch(`/api/rag/file?source=${encodeURIComponent(key)}`).catch(() => null);
  if (r?.ok) return r;
  const body = await r?.json().catch(() => null);
  throw new Error(body?.error || "Arc could not open this document.");
}

/** One document, to read. PDFs open at the page a search result came from. */
function DocumentView({ doc, startPage, backLabel, onBack }) {
  const [page, setPage] = useState(startPage || 1);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const heading = useRef(null);
  const isPdf = doc.type === "PDF";
  const load = useCallback(
    () =>
      fetchFile(doc.key)
        .then((r) => r.arrayBuffer())
        .catch((exc) => {
          setError(exc.message);
          throw exc;
        }),
    [doc.key],
  );

  useEffect(() => {
    heading.current.focus();
    if (!isPdf) fetchFile(doc.key).then((r) => r.text()).then(setText, (exc) => setError(exc.message));
  }, [doc.key, isPdf]);

  return (
    <section className="doc-view" aria-label="Open document">
      <div className="doc-view-head">
        <button type="button" className="button-secondary rv-btn" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" /> {backLabel}
        </button>
        <h2 ref={heading} tabIndex={-1}>
          {doc.title}
        </h2>
      </div>
      <div className="ws-view">
        {error ? <p className="rv-empty" role="alert">{error}</p> : null}
        {!error && isPdf ? (
          <Suspense fallback={<p className="rv-empty">Opening PDF…</p>}>
            <PdfReader load={load} page={page} onPage={setPage} />
          </Suspense>
        ) : null}
        {!error && !isPdf ? (
          <pre className="ws-textfile" tabIndex={0} aria-label={doc.title}>
            {text}
          </pre>
        ) : null}
      </div>
    </section>
  );
}

function AddDialog({ files, docs, onFiles, onClose, onAdded }) {
  const ref = useRef(null);
  const [subject, setSubject] = useState("");
  const [kind, setKind] = useState("unknown");
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState({});

  useEffect(() => {
    ref.current.showModal();
  }, []);

  const rows = files.map((file) => ({ file, problem: failed[file.name] || fileProblem(file, docs) }));
  const ready = rows.filter((r) => !r.problem);

  async function submit(ev) {
    ev.preventDefault();
    const errors = {};
    const added = [];
    for (const { file } of ready) {
      setBusy(file.name);
      const error = await upload(file, subject, kind).catch(() => "Arc is not answering. Try again.");
      if (error) errors[file.name] = error;
      else added.push(file);
    }
    setBusy("");
    onAdded(added);
    if (!Object.keys(errors).length) return onClose();
    setFailed(errors);
    onFiles(files.filter((f) => !added.includes(f)));
  }

  return (
    <dialog
      ref={ref}
      className="doc-dialog"
      aria-labelledby="doc-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form onSubmit={submit}>
        <h2 id="doc-dialog-title">Add documents</h2>
        <ul className="doc-files">
          {rows.map(({ file, problem }) => (
            <li key={file.name}>
              <span className="rv-row-main">
                <span className="doc-file-name">{file.name}</span>
                {problem ? <span className="doc-problem">{problem}</span> : null}
                {busy === file.name ? <span className="rv-row-meta">Reading…</span> : null}
              </span>
              <button type="button" className="doc-icon-btn" aria-label={`Remove ${file.name}`} disabled={Boolean(busy)} onClick={() => onFiles(files.filter((f) => f !== file))}>
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <label className="doc-field">
          Subject
          <select className="rv-field" value={subject} onChange={(e) => setSubject(e.target.value)} required>
            <option value="">Choose a subject</option>
            {SUBJECTS.map((id) => (
              <option key={id} value={id}>
                {subjectLabel(id)}
              </option>
            ))}
          </select>
        </label>
        <div className="doc-field" role="group" aria-labelledby="doc-kind">
          <span id="doc-kind">What is it?</span>
          <div className="rv-segmented">
            {KINDS.map((k) => (
              <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
                {k.label}
              </button>
            ))}
          </div>
        </div>
        <label className="doc-rights">
          <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />I have the right to use {files.length === 1 ? "this file" : "these files"}.
        </label>
        <div className="doc-actions">
          <button type="button" className="button-secondary rv-btn" disabled={Boolean(busy)} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button-primary rv-btn" disabled={!rights || !subject || !ready.length || Boolean(busy)}>
            {busy ? "Adding…" : `Add ${plural(ready.length, "document")}`}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function DocumentsTab() {
  const picker = useRef(null);
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [subject, setSubject] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(null);
  const [results, setResults] = useState(null);

  function load() {
    return fetch("/api/rag/inventory")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setDocs(documentsFrom(d.items)))
      .catch(() => {
        setDocs((old) => old || []);
        setError("Could not load your documents.");
      });
  }

  useEffect(() => {
    load();
  }, []);

  const own = useMemo(() => (docs || []).filter((d) => !d.included), [docs]);
  const subjects = useMemo(() => [...new Set((docs || []).map((d) => d.subject))].sort(), [docs]);
  const shown = (docs || []).filter((d) => !subject || d.subject === subject);
  const docOf = (passage) => (docs || []).find((d) => d.key === (passage.source || passage.path));

  function choose(list) {
    setStatus("");
    if (list?.length) setFiles([...list]);
  }

  async function search(ev) {
    ev.preventDefault();
    setError("");
    const q = query.trim();
    if (!q) return setResults(null);
    try {
      const r = await fetch("/api/rag/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      if (!r.ok) throw new Error();
      const body = await r.json();
      const hits = (body.passages || []).map((p) => ({ doc: docOf(p), id: p.node_id || p.path, ...excerpt(p.text || "", q) }));
      setResults({ query: q, hits: hits.filter((h) => h.doc && h.parts) });
    } catch {
      setError("The search did not work. Try again.");
    }
  }

  if (open) {
    return <DocumentView doc={open.doc} startPage={open.page} backLabel={results ? "Back to results" : "Back to documents"} onBack={() => setOpen(null)} />;
  }

  const addButton = (
    <button type="button" className="button-primary rv-btn rv-toolbar-end" onClick={() => picker.current.click()}>
      Add documents
    </button>
  );

  return (
    <div
      className={`library-documents${dragging ? " is-dragging" : ""}`}
      onDragOver={(e) => {
        if (![...e.dataTransfer.types].includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        choose(e.dataTransfer.files);
      }}
    >
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        aria-label="Choose documents"
        accept=".pdf,.md,.txt"
        onChange={(e) => {
          choose(e.target.files);
          e.target.value = "";
        }}
      />
      <form className="rv-toolbar" role="search" onSubmit={search}>
        <div className="rv-search">
          <input
            className="rv-field"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!e.target.value) setResults(null);
            }}
            placeholder="Search inside your documents, e.g. op amp gain"
            aria-label="Search inside your documents"
          />
        </div>
        <button type="submit" className="button-secondary rv-btn">
          <Search size={16} aria-hidden="true" /> Search
        </button>
        {addButton}
      </form>
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      <p className="doc-status" role="status">{status}</p>

      {results ? (
        <section className="doc-results" aria-label="Search results">
          <div className="doc-results-head">
            <h2>
              {results.hits.length ? `${plural(results.hits.length, "passage")} for “${results.query}”` : `Nothing found for “${results.query}”`}
            </h2>
            <button type="button" className="button-secondary rv-btn" onClick={() => setResults(null)}>
              Back to documents
            </button>
          </div>
          {results.hits.length ? (
            <ul className="rv-panel doc-list">
              {results.hits.map((hit) => (
                <li key={hit.id} className="doc-hit">
                  <button type="button" className="doc-hit-title" onClick={() => setOpen({ doc: hit.doc, page: hit.page })}>
                    <strong>{hit.doc.title}</strong>
                    {hit.page ? <span>Open page {hit.page}</span> : <span>Open</span>}
                  </button>
                  <p>{hit.parts.map((p, i) => (p.match ? <mark key={i}>{p.text}</mark> : p.text))}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rv-empty">Try fewer words, or the exact term from your notes.</p>
          )}
        </section>
      ) : (
        <>
          {docs === null ? <p className="rv-empty">Loading your documents…</p> : null}
          {subjects.length > 1 ? (
            <div className="library-domain-chips" role="group" aria-label="Subject">
              {["", ...subjects.filter(Boolean)].map((id) => (
                <button key={id} type="button" className="gallery-filter-chip" aria-pressed={subject === id} onClick={() => setSubject(id)}>
                  {id ? subjectLabel(id) : "All"} · {id ? docs.filter((d) => d.subject === id).length : docs.length}
                </button>
              ))}
            </div>
          ) : null}
          {shown.length ? (
            <ul className="rv-panel doc-list">
              {shown.map((d) => (
                <li key={d.key}>
                  <button type="button" className="doc-row" onClick={() => setOpen({ doc: d })}>
                  <span className="rv-book-icon" aria-hidden="true">
                    <FileText size={18} strokeWidth={1.5} />
                  </span>
                  <span className="rv-row-main">
                    <span className="rv-row-title">{d.title}</span>
                    <span className="rv-row-meta">
                      {subjectLabel(d.subject)} · {d.type}
                      {d.included ? " · Comes with Arc" : ""}
                    </span>
                  </span>
                  {d.unreadable ? <span className="doc-scan">Scan: can’t be searched</span> : null}
                    <ChevronRight size={16} className="rv-row-go" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {docs ? (
            <button type="button" className={`doc-drop${own.length ? "" : " is-large"}`} onClick={() => picker.current.click()}>
              <FileUp size={20} strokeWidth={1.5} aria-hidden="true" />
              <span>
                <strong>{own.length ? "Drop more files here" : "Drop your notes, tutorials or textbooks here"}</strong>
                <span className="rv-row-meta">PDF, Markdown or text, up to 20 MB each. They stay on this computer.</span>
              </span>
            </button>
          ) : null}
        </>
      )}
      {files.length ? (
        <AddDialog
          files={files}
          docs={docs || []}
          onFiles={setFiles}
          onClose={() => setFiles([])}
          onAdded={(added) => {
            if (!added.length) return;
            setStatus(added.length === 1 ? `Added ${titleFrom(added[0].name)}.` : `Added ${added.length} documents.`);
            setResults(null);
            load();
          }}
        />
      ) : null}
    </div>
  );
}
