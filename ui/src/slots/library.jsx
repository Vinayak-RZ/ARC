import { useEffect, useState } from "react";
import { MascotState } from "../components/MascotState.jsx";
import { packLabel } from "../lib/packLabels.js";
import { ReferenceRecord } from "../reference/ReferenceRecord.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { DocumentsTab } from "./documents.jsx";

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
