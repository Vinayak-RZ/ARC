import { useEffect, useMemo, useState } from "react";
import { BookOpen } from "lucide-react";
import { MascotState } from "../components/MascotState.jsx";
import { packLabel } from "../lib/packLabels.js";
import { ReferenceRecord } from "../reference/ReferenceRecord.jsx";
import { PageHeader } from "../components/PageHeader.jsx";

const DOMAINS = [
  "circuits",
  "signals",
  "electronics",
  "machines",
  "power",
  "control",
  "power_electronics",
  "measurements",
  "em",
  "maths",
];
const LICENCES = ["CC-BY", "commercial-byo", "unknown"];
const NEW_BOOK = "__new__";

function bookIds(items) {
  return [...new Set((items || []).map((row) => row.book_id).filter(Boolean))];
}

function ReferenceTab() {
  const [domains, setDomains] = useState([]);
  const [q, setQ] = useState("");
  const [domain, setDomain] = useState("");
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/reference")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setDomains((d.domains || []).filter((x) => x.id !== "course_context")))
      .catch(() => setError("Could not load the reference catalog."))
      .finally(() => setLoading(false));
  }, []);

  /** Show records for some words, or for one domain chip. */
  async function find(query, chip = "") {
    setError("");
    setDomain(chip);
    if (!query) {
      setResults([]);
      setSearched(false);
      return;
    }
    try {
      const r = await fetch(`/api/reference?limit=50&q=${encodeURIComponent(query)}`);
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || "search");
      setResults(chip ? (body.results || []).filter((row) => row.domain === chip) : body.results || []);
      setSearched(true);
    } catch (exc) {
      setError(exc.message || "Search failed.");
      setSearched(true);
    }
  }

  async function openRecord(id) {
    setError("");
    try {
      const r = await fetch(`/api/reference/${encodeURIComponent(id)}`);
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || "missing");
      setSelected(body.record);
      requestAnimationFrame(() => document.getElementById("ref-title")?.focus());
    } catch (exc) {
      setError(exc.message || "Could not open record.");
    }
  }

  if (loading) {
    return <MascotState kind="loading" size={56} title="Loading reference…" message="Bundled NEC/IEEE tables and course data." />;
  }
  if (error && !domains.length) {
    return <MascotState kind="error" title="Reference unavailable" message={error} />;
  }

  return (
    <div className="library-reference">
      <form className="rv-toolbar" onSubmit={(e) => { e.preventDefault(); find(q.trim()); }}>
        <div className="rv-search">
          <input className="rv-field" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tables, e.g. AWG 12 ampacity" aria-label="Search reference" />
        </div>
        <button type="submit" className="button-primary rv-btn">
          Search
        </button>
      </form>
      {error ? <p className="error-text">{error}</p> : null}
      <div className="library-domain-chips" role="group" aria-label="Browse by topic">
        {domains.map((d) => (
          <button
            key={d.id}
            type="button"
            className="gallery-filter-chip"
            aria-pressed={domain === d.id}
            onClick={() => { setQ(""); find(d.id, d.id); }}
          >
            {packLabel(d.id)} · {d.count}
          </button>
        ))}
      </div>
      {!searched && !selected ? <p className="hint">Pick a topic, or search. Every value says where it comes from.</p> : null}
      {searched && !results.length && !error ? <p className="hint">No references match that search.</p> : null}
      {results.length || selected ? (
        <div className="ref-layout">
          <ul className="ref-list" aria-label="Matching references">
            {results.map((row) => (
              <li key={row.id}>
                <button type="button" aria-current={selected?.id === row.id} onClick={() => openRecord(row.id)}>
                  {row.title}
                  {domain ? null : <span>{packLabel(row.domain) || row.domain}</span>}
                </button>
              </li>
            ))}
          </ul>
          {selected ? <ReferenceRecord record={selected} domain={packLabel(selected.domain) || selected.domain} /> : <p className="hint">Choose one to see its values.</p>}
        </div>
      ) : null}
    </div>
  );
}

function BooksTab() {
  const [addOpen, setAddOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [bookId, setBookId] = useState("");
  const [newBook, setNewBook] = useState("");
  const [chapter, setChapter] = useState("");
  const [domain, setDomain] = useState("circuits");
  const [licence, setLicence] = useState("commercial-byo");
  const [folder, setFolder] = useState("");
  const [rights, setRights] = useState(false);
  const [file, setFile] = useState(null);
  const [query, setQuery] = useState("");
  const [passageQuery, setPassageQuery] = useState("");
  const [filterBook, setFilterBook] = useState("");
  const [hit, setHit] = useState(null);

  const books = useMemo(() => bookIds(items), [items]);
  const sourceRows = useMemo(() => {
    const byBook = new Map();
    for (const row of items) {
      const bid = row.book_id;
      if (!bid) continue;
      const prev = byBook.get(bid);
      const chapters = new Set(prev?.chapters || []);
      if (row.chapter_id) chapters.add(row.chapter_id);
      byBook.set(bid, {
        book_id: bid,
        licence_tag: row.licence_tag,
        domain_tag: row.domain_tag,
        chapters,
        count: (prev?.count || 0) + 1,
      });
    }
    return [...byBook.values()];
  }, [items]);

  function load() {
    setLoading(true);
    fetch("/api/rag/inventory")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setItems(d.items || []))
      .catch(() => {
        setItems([]);
        setError("Could not load the book inventory.");
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function ingest(ev) {
    ev.preventDefault();
    setError("");
    setStatus("");
    if (!rights) {
      setError("Confirm you have rights to this file.");
      return;
    }
    if (!file) {
      setError("Choose a .pdf, .md, or .txt file.");
      return;
    }
    const bid = bookId === NEW_BOOK ? newBook : bookId;
    if (!bid) {
      setError("Pick an existing book or name a new one.");
      return;
    }
    const params = new URLSearchParams({
      rights: "true",
      filename: file.name,
      book_id: bid,
      chapter_id: chapter,
      domain_tag: domain,
      licence_tag: licence,
      folder_tag: folder,
    });
    try {
      const r = await fetch(`/api/rag/upload?${params}`, { method: "POST", body: file });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || "upload");
      setStatus(`Ingested ${file.name} as ${bid}.`);
      setFile(null);
      setAddOpen(false);
      load();
    } catch (exc) {
      setError(exc.message || "Could not ingest the file.");
    }
  }

  return (
    <div className="library-books">
      <div className="rv-toolbar">
        <div className="rv-search">
          <input
            className="rv-field"
            type="search"
            placeholder="Search your books"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search sources"
          />
        </div>
        <button type="button" className="button-primary rv-btn rv-toolbar-end" onClick={() => setAddOpen(true)}>
          Add a book
        </button>
      </div>
      {loading ? <p className="rv-empty">Loading books…</p> : null}
      {!loading && items.length === 0 ? (
        <div className="rv-books-empty">
          <span className="rv-book-icon" aria-hidden="true">
            <BookOpen size={22} strokeWidth={1.5} />
          </span>
          <h2>Your books stay on this machine</h2>
          <p>Add a textbook or lab sheet you have the right to use. Arc cites it when a problem needs it.</p>
          <button type="button" className="button-primary rv-btn" onClick={() => setAddOpen(true)}>
            Add a book
          </button>
        </div>
      ) : null}
      {sourceRows.length ? (
        <ul className="rv-panel rv-books">
          {sourceRows
            .filter((row) => !query || String(row.book_id).toLowerCase().includes(query.toLowerCase()))
            .slice(0, 40)
            .map((row) => (
              <li key={row.book_id} className="rv-book">
                <span className="rv-book-icon" aria-hidden="true">
                  <BookOpen size={18} strokeWidth={1.5} />
                </span>
                <span className="rv-row-main">
                  <span className="rv-row-title">{row.book_id}</span>
                  <span className="rv-row-meta">
                    {row.licence_tag === "commercial-byo" ? "Textbook" : row.licence_tag || "Source"}
                    {row.domain_tag ? ` · ${packLabel(row.domain_tag)}` : ""}
                  </span>
                </span>
                <span className="rv-row-meta rv-book-count">
                  {row.chapters.size
                    ? `${row.chapters.size} chapter${row.chapters.size === 1 ? "" : "s"}`
                    : `${row.count} section${row.count === 1 ? "" : "s"}`}
                </span>
              </li>
            ))}
        </ul>
      ) : null}
      {addOpen ? (
        <div className="library-dialog-overlay" role="presentation" onClick={() => setAddOpen(false)}>
          <div
            className="library-dialog card-surface"
            role="dialog"
            aria-modal="true"
            aria-labelledby="library-add-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="library-add-title">Add a book</h2>
            <form
              className="library-form"
              onSubmit={(ev) => {
                void ingest(ev);
              }}
            >
        <label className="field">
          Book
          <select value={bookId} onChange={(e) => setBookId(e.target.value)} aria-label="Book">
            <option value="">Select a book</option>
            {books.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
            <option value={NEW_BOOK}>New book</option>
          </select>
        </label>
        {bookId === NEW_BOOK ? (
          <label className="field">
            New book id
            <input value={newBook} onChange={(e) => setNewBook(e.target.value)} />
          </label>
        ) : null}
        <label className="field">
          File
          <input type="file" accept=".pdf,.md,.txt,application/pdf,text/markdown,text/plain" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
        <label className="field">
          Chapter
          <input value={chapter} onChange={(e) => setChapter(e.target.value)} />
        </label>
        <label className="field">
          Domain
          <select value={domain} onChange={(e) => setDomain(e.target.value)} aria-label="Domain">
            {DOMAINS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Licence
          <select value={licence} onChange={(e) => setLicence(e.target.value)} aria-label="Licence">
            {LICENCES.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Folder tag
          <input value={folder} onChange={(e) => setFolder(e.target.value)} />
        </label>
        <label className="rights">
          <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />I have rights to this file. Do not upload a commercial textbook into git.
        </label>
        <div className="library-dialog-actions">
          <button type="button" className="button-secondary" onClick={() => setAddOpen(false)}>
            Cancel
          </button>
          <button className="button-primary" type="submit" disabled={!rights}>
            Ingest
          </button>
        </div>
        {error ? <p className="error-text">{error}</p> : null}
        {status ? <p className="hint">{status}</p> : null}
            </form>
          </div>
        </div>
      ) : null}
      <form
        className="library-form card-surface"
        onSubmit={async (ev) => {
          ev.preventDefault();
          setError("");
          setHit(null);
          const q = passageQuery.trim();
          if (!q) {
            setError("Enter a retrieve query.");
            return;
          }
          const payload = { query: q };
          if (filterBook) payload.book_id = filterBook;
          try {
            const r = await fetch("/api/rag/query", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });
            const body = await r.json();
            if (!r.ok) throw new Error(body.error || "query");
            setHit(body);
          } catch (exc) {
            setError(exc.message || "Could not retrieve.");
          }
        }}
      >
        <h2>Search inside your books</h2>
        <div className="rv-toolbar">
          <div className="rv-search">
            <input
              className="rv-field"
              value={passageQuery}
              onChange={(e) => setPassageQuery(e.target.value)}
              placeholder="e.g. superposition with a current source"
              aria-label="Retrieve query"
            />
          </div>
          <select className="rv-field rv-select" value={filterBook} onChange={(e) => setFilterBook(e.target.value)} aria-label="Filter book">
            <option value="">All books</option>
            {books.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
          <button className="button-secondary rv-btn" type="submit">
            Search
          </button>
        </div>
        {hit?.empty ? <p className="empty">No passages for that query.</p> : null}
        {hit && !hit.empty
          ? (hit.passages || []).map((p, idx) => (
              <article key={p.node_id || idx} className="passage">
                <p className="hint">
                  {p.book_id || "unknown"} {p.chapter_id ? `ch ${p.chapter_id}` : ""} {p.page ? `p. ${p.page}` : ""}
                </p>
                <p className="prose">{p.text}</p>
              </article>
            ))
          : null}
      </form>
    </div>
  );
}

export function Library() {
  const [tab, setTab] = useState("reference");
  return (
    <section className="page-column library" aria-label="Library">
      <PageHeader title="Library" />
      <div className="settings-tabs tabs-underline" role="tablist">
        <button type="button" role="tab" className="tab-underline" aria-selected={tab === "reference"} onClick={() => setTab("reference")}>
          Reference
        </button>
        <button type="button" role="tab" className="tab-underline" aria-selected={tab === "books"} onClick={() => setTab("books")}>
          Your books
        </button>
      </div>
      {tab === "reference" ? <ReferenceTab /> : <BooksTab />}
    </section>
  );
}
