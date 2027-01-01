import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, FileUp, Plus, Search, X } from "lucide-react";
import { packLabel } from "../lib/packLabels.js";
import { docSubjectKey, monogramOf, themeForSubject } from "../lib/libraryMeta.js";
import { BookCoverMark } from "../components/LibraryEmblem.jsx";
import { useHosted } from "../lib/hosted.js";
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
        <button type="button" className="lib-reset-btn" onClick={onBack}>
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
          <button type="button" className="doc-dialog-btn" disabled={Boolean(busy)} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="doc-dialog-btn is-primary" disabled={!rights || !subject || !ready.length || Boolean(busy)}>
            {busy ? "Adding…" : `Add ${plural(ready.length, "document")}`}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function DocumentsTab({ tabBar, onThemeChange }) {
  const picker = useRef(null);
  const hosted = useHosted();
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [subject, setSubject] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(null);
  const [results, setResults] = useState(null);

  const stageKey = open ? docSubjectKey(open.doc.subject) : subject ? docSubjectKey(subject) : "electronics";
  const stageTheme = themeForSubject(stageKey);
  const isDarkInk = stageTheme.on === "#1b2430";

  useEffect(() => {
    onThemeChange?.(stageTheme);
  }, [stageTheme, onThemeChange]);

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

  const stageStyle = {
    "--lib-bg": stageTheme.bg,
    "--lib-block": stageTheme.block,
    "--lib-on": stageTheme.on,
    "--lib-hi": stageTheme.hi,
  };

  return (
    <div
      className={`library-documents${dragging ? " is-dragging" : ""}`}
      style={stageStyle}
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
        if (!hosted) choose(e.dataTransfer.files);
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

      <header className="lib-stage" data-subject={stageKey} data-ink={isDarkInk ? "dark" : "light"}>
        <div className="lib-in">
          <div className="lib-stage-grid">
            <div className="lib-stage-left">
              <div className="lib-stage-pills">
                {tabBar}
                {!open && !hosted ? (
                  <button type="button" className="lib-pill-ghost" onClick={() => picker.current.click()}>
                    <Plus size={14} aria-hidden="true" /> Add documents
                  </button>
                ) : null}
                {open ? (
                  <button type="button" className="lib-pill-ghost" onClick={() => setOpen(null)}>
                    <ArrowLeft size={14} aria-hidden="true" /> {results ? "Back to results" : "All documents"}
                  </button>
                ) : null}
              </div>
              <h1 className="lib-title">{open ? "Reading desk" : subject ? subjectLabel(subject) : "Your documents"}</h1>
              <p className="lib-lede">
                {open
                  ? open.doc.title
                  : hosted
                    ? "Search every passage of the notes that come with Arc."
                    : "Local textbooks, class notes, and PDFs. Search every passage without uploading anything off this machine."}
              </p>
              {!open ? (
                <form className="lib-search-row" role="search" onSubmit={search}>
                  <div className="lib-search-wrap">
                    <input
                      className="lib-search-input"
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
                  <button type="submit" className="lib-pill-btn">
                    <Search size={16} aria-hidden="true" /> Search
                  </button>
                </form>
              ) : null}
              {error ? <p className="lib-stage-error" role="alert">{error}</p> : null}
            </div>

            <div className="lib-exhibit" aria-label="Book shelf preview">
              <div className="lib-exhibit-head">
                <span className="lib-exhibit-kicker">On your shelf</span>
                <span className="lib-exhibit-stat">{docs ? plural(docs.length, "volume") : "Loading"}</span>
              </div>
              {shown.length ? (
                <div className="doc-stage-rack" aria-hidden="true">{/* the shelf below offers the same documents by name */}
                  {shown.slice(0, 10).map((d, idx) => {
                    const tk = docSubjectKey(d.subject);
                    const t = themeForSubject(tk);
                    const h = 88 + ((idx * 17) % 34);
                    return (
                      <button
                        key={d.key}
                        type="button"
                        className="doc-stage-spine"
                        tabIndex={-1}
                        title={d.title}
                        aria-label={`Open ${d.title}`}
                        style={{ "--bk-bg": t.bg, "--bk-on": t.on, "--book-h": `${h}px` }}
                        onClick={() => setOpen({ doc: d })}
                      >
                        <span className="doc-stage-spine-ext">{d.type || "DOC"}</span>
                        <span className="doc-stage-spine-mono">{monogramOf(d.title)}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="doc-stage-empty">Drop PDF, Markdown, or text notes below to fill your reading shelf.</p>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="lib-reading-room">
        <div className="lib-in" style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
          <p className="doc-status" role="status">{status}</p>

          {open ? (
            <DocumentView
              doc={open.doc}
              startPage={open.page}
              backLabel={results ? "Back to results" : "Back to documents"}
              onBack={() => setOpen(null)}
            />
          ) : results ? (
            <section className="doc-results" aria-label="Search results">
              <div className="doc-results-head">
                <h2>
                  {results.hits.length ? `${plural(results.hits.length, "passage")} for “${results.query}”` : `Nothing found for “${results.query}”`}
                </h2>
                <button type="button" className="lib-reset-btn" onClick={() => setResults(null)}>
                  <ArrowLeft size={14} aria-hidden="true" /> Back to documents
                </button>
              </div>
              {results.hits.length ? (
                <ul className="doc-hit-list">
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
                <div className="lib-empty-room">
                  <h3>No matching passages</h3>
                  <p>Try fewer words, or use the exact term that appears inside your notes.</p>
                </div>
              )}
            </section>
          ) : (
            <>
              {docs === null ? <p className="rv-empty">Loading your documents…</p> : null}
              {subjects.length > 1 ? (
                <div className="doc-filter-row">
                  <div className="doc-chips" role="group" aria-label="Subject">
                    {["", ...subjects.filter(Boolean)].map((id) => {
                      const t = themeForSubject(docSubjectKey(id));
                      return (
                        <button
                          key={id}
                          type="button"
                          className="doc-chip"
                          aria-pressed={subject === id}
                          style={id ? { "--chip-bg": t.bg, "--chip-on": t.on } : undefined}
                          onClick={() => setSubject(id)}
                        >
                          {id ? subjectLabel(id) : "All"} · {id ? docs.filter((d) => d.subject === id).length : docs.length}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {shown.length ? (
                <ul className="doc-shelf-grid" aria-label="Documents shelf">
                  {shown.map((d) => {
                    const tk = docSubjectKey(d.subject);
                    const t = themeForSubject(tk);
                    return (
                      <li key={d.key}>
                        <button
                          type="button"
                          className="doc-card"
                          style={{ "--bk-bg": t.bg, "--bk-on": t.on, "--bk-hi": t.hi }}
                          onClick={() => setOpen({ doc: d })}
                        >
                          <div className="doc-card-cover">
                            <span className="doc-card-monogram">{monogramOf(d.title)}</span>
                            <BookCoverMark subject={tk} size={42} />
                            <span className="doc-card-type">{d.type || "DOC"}</span>
                          </div>
                          <div className="doc-card-body">
                            <span className="doc-card-title">{d.title}</span>
                            <span className="doc-card-meta">
                              {subjectLabel(d.subject)} · {d.type}
                              {d.included ? " · Comes with Arc" : ""}
                            </span>
                            {d.unreadable ? <span className="doc-scan">Scan: cannot be searched</span> : null}
                            <span className="doc-card-foot">
                              <span>Open reader</span>
                              <ArrowRight size={15} aria-hidden="true" />
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {docs && hosted ? (
                <p className="doc-drop-meta">To add your own notes and books, use Arc on your own computer.</p>
              ) : null}
              {docs && !hosted ? (
                <button type="button" className={`doc-drop${own.length ? "" : " is-large"}`} onClick={() => picker.current.click()}>
                  <FileUp size={22} strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    <strong>{own.length ? "Drop more files here" : "Drop your notes, tutorials or textbooks here"}</strong>
                    <span className="doc-drop-meta">PDF, Markdown or text, up to 20 MB each. They stay on this computer.</span>
                  </span>
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>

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
