import { useEffect, useState } from "react";
import { MascotState } from "../components/MascotState.jsx";
import { packLabel } from "../lib/packLabels.js";
import { PageHeader } from "../components/PageHeader.jsx";
import { DocumentsTab } from "./documents.jsx";

function ReferenceTab() {
  const [domains, setDomains] = useState([]);
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/reference")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setDomains(d.domains || []))
      .catch(() => setError("Could not load the reference catalog."))
      .finally(() => setLoading(false));
  }, []);

  async function search(ev) {
    ev?.preventDefault();
    setError("");
    const query = q.trim();
    if (!query) {
      setResults([]);
      setSearched(false);
      return;
    }
    try {
      const r = await fetch(`/api/reference?q=${encodeURIComponent(query)}`);
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || "search");
      setResults(body.results || []);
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
      <form className="rv-toolbar" onSubmit={search}>
        <div className="rv-search">
          <input className="rv-field" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tables, e.g. AWG 12 ampacity" aria-label="Search reference" />
        </div>
        <button type="submit" className="button-primary rv-btn">
          Search
        </button>
      </form>
      {error ? <p className="error-text">{error}</p> : null}
      <div className="library-domain-chips" role="list">
        {domains.map((d) => (
          <button
            key={d.id}
            type="button"
            className="gallery-filter-chip"
            role="listitem"
            onClick={() => {
              setQ(d.id);
              setTimeout(() => search({ preventDefault() {} }), 0);
            }}
          >
            {packLabel(d.id)} · {d.count}
          </button>
        ))}
      </div>
      <ul className="library-ref-results">
        {results.map((row) => (
          <li key={row.id}>
            <button type="button" className="library-ref-hit" onClick={() => openRecord(row.id)}>
              <strong>{row.title}</strong>
              <span className="hint">{packLabel(row.domain) || row.domain}</span>
            </button>
          </li>
        ))}
      </ul>
      {searched && !results.length && !error ? (
        <p className="hint">No references match that search.</p>
      ) : null}
      {selected ? (
        <article className="library-ref-detail card-surface">
          <h3>{selected.title}</h3>
          <p className="hint">{packLabel(selected.domain) || selected.domain}</p>
          <details className="library-ref-diagnostics">
            <summary>Diagnostics</summary>
            <p className="hint">{selected.id}</p>
          </details>
          <pre className="number-display">{JSON.stringify(selected.values, null, 2)}</pre>
          <p className="hint">
            {selected.source?.title} {selected.source?.edition} §{selected.source?.clause}
          </p>
        </article>
      ) : null}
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
        <button type="button" role="tab" className="tab-underline" aria-selected={tab === "documents"} onClick={() => setTab("documents")}>
          Your documents
        </button>
      </div>
      {tab === "reference" ? <ReferenceTab /> : <DocumentsTab />}
    </section>
  );
}
