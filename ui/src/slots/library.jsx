import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Search } from "lucide-react";
import { packLabel } from "../lib/packLabels.js";
import { domainMetaOf, sortDomains, themeForSubject } from "../lib/libraryMeta.js";
import { DomainDiagram } from "../components/LibraryEmblem.jsx";
import { ReferenceRecord } from "../reference/ReferenceRecord.jsx";
import { DocumentsTab } from "./documents.jsx";
import "./library.css";

const DEFAULT_REF_THEME = { bg: "#285fc5", block: "#1f4da3", on: "#ffffff", hi: "#ffd77a" };

function useTopbarSync(bg, on) {
  useEffect(() => {
    const shell = document.querySelector(".product-shell");
    if (!shell) return undefined;
    shell.style.setProperty("--bc-topbar-bg", bg);
    shell.style.setProperty("--bc-topbar-on", on);
    return () => {
      shell.style.removeProperty("--bc-topbar-bg");
      shell.style.removeProperty("--bc-topbar-on");
    };
  }, [bg, on]);
}

function ReferenceTab({ tabBar, onThemeChange }) {
  const [domains, setDomains] = useState([]);
  const [q, setQ] = useState("");
  const [domain, setDomain] = useState("");
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [hoveredDomain, setHoveredDomain] = useState("");

  useEffect(() => {
    setLoading(true);
    fetch("/api/reference")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setDomains(sortDomains((d.domains || []).filter((x) => x.id !== "course_context"))))
      .catch(() => setError("Could not load the reference catalog."))
      .finally(() => setLoading(false));
  }, []);

  const totalRecords = useMemo(() => domains.reduce((acc, d) => acc + (d.count || 0), 0), [domains]);

  const activeDomainId = domain || selected?.domain || "";
  const activeMeta = activeDomainId ? domainMetaOf(activeDomainId) : null;
  const stageTheme = activeMeta ? themeForSubject(activeMeta.subject) : DEFAULT_REF_THEME;
  const isDarkInk = stageTheme.on === "#1b2430";
  const stageSubject = activeMeta ? activeMeta.subject : "circuits";

  useEffect(() => {
    onThemeChange?.(stageTheme);
  }, [stageTheme, onThemeChange]);

  const previewDomainId = hoveredDomain || activeDomainId;
  const previewDomain = domains.find((d) => d.id === previewDomainId);
  const previewMeta = previewDomainId ? domainMetaOf(previewDomainId) : null;

  /** Show records for some words, or for one domain shelf. */
  async function find(query, chip = "") {
    setError("");
    setDomain(chip);
    setSelected(null);
    if (!query) {
      setResults([]);
      setSearched(false);
      return;
    }
    try {
      const r = await fetch(`/api/reference?limit=50&q=${encodeURIComponent(query)}`);
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || "search");
      const rows = chip ? (body.results || []).filter((row) => row.domain === chip) : body.results || [];
      setResults(rows);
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

  function resetToShelves() {
    setQ("");
    setDomain("");
    setResults([]);
    setSearched(false);
    setSelected(null);
    setError("");
  }

  const stageStyle = {
    "--lib-bg": stageTheme.bg,
    "--lib-block": stageTheme.block,
    "--lib-on": stageTheme.on,
    "--lib-hi": stageTheme.hi,
  };

  const showingResults = searched || Boolean(selected) || results.length > 0;

  return (
    <div className="library-reference" style={stageStyle}>
      <header className="lib-stage" data-subject={stageSubject} data-ink={isDarkInk ? "dark" : "light"}>
        <div className="lib-in">
          <div className="lib-stage-grid">
            <div className="lib-stage-left">
              <div className="lib-stage-pills">
                {tabBar}
                {showingResults ? (
                  <button type="button" className="lib-pill-ghost" onClick={resetToShelves}>
                    <ArrowLeft size={14} aria-hidden="true" /> All shelves
                  </button>
                ) : null}
              </div>
              <h1 className="lib-title">{activeDomainId ? packLabel(activeDomainId) : "Library"}</h1>
              <p className="lib-lede">
                {activeMeta
                  ? activeMeta.summary
                  : "Standards, wiring tables, and benchmark grids. Every number names the source it came from."}
              </p>
              <form
                className="lib-search-row"
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  find(q.trim());
                }}
              >
                <div className="lib-search-wrap">
                  <input
                    className="lib-search-input"
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search tables, e.g. AWG 12 ampacity"
                    aria-label="Search reference"
                  />
                </div>
                <button type="submit" className="lib-pill-btn">
                  <Search size={16} aria-hidden="true" /> Search
                </button>
              </form>
              {error ? <p className="lib-stage-error" role="alert">{error}</p> : null}
            </div>

            <div className="lib-exhibit" aria-label="Standards shelves overview">
              <div className="lib-exhibit-head">
                <span className="lib-exhibit-kicker">
                  {previewMeta ? previewMeta.code : "Bundled standards"}
                </span>
                <span className="lib-exhibit-stat">
                  {previewDomain
                    ? `${previewDomain.count} ${previewDomain.count === 1 ? "record" : "records"}`
                    : loading
                      ? "Loading"
                      : `${totalRecords} records · ${domains.length} shelves`}
                </span>
              </div>

              {previewDomainId && previewMeta ? (
                <div className="lib-exhibit-plate">
                  <DomainDiagram id={previewDomainId} size={82} />
                  <div>
                    <div className="lib-exhibit-code">{previewMeta.code}</div>
                    <div className="lib-exhibit-name">{packLabel(previewDomainId)}</div>
                    <p className="lib-exhibit-summary">{previewMeta.summary}</p>
                  </div>
                </div>
              ) : (
                <div className="lib-spine-rack">
                  {domains.map((d, idx) => {
                    const meta = domainMetaOf(d.id);
                    const t = themeForSubject(meta.subject);
                    const h = 58 + Math.min(42, Math.round((d.count || 1) * 6)) + ((idx % 2) * 4);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        className="lib-spine"
                        title={`${packLabel(d.id)} (${d.count})`}
                        aria-label={`Shelf spine: ${packLabel(d.id)}`}
                        style={{ "--sp-bg": t.bg, "--sp-on": t.on, "--spine-h": `${Math.min(100, h)}%` }}
                        onMouseEnter={() => setHoveredDomain(d.id)}
                        onMouseLeave={() => setHoveredDomain("")}
                        onFocus={() => setHoveredDomain(d.id)}
                        onBlur={() => setHoveredDomain("")}
                        onClick={() => {
                          setQ("");
                          find(d.id, d.id);
                        }}
                      >
                        <span className="lib-spine-count">{d.count}</span>
                        <span className="lib-spine-bar" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {loading ? (
        <section className="lib-mosaic-section" aria-label="Loading reference shelves">
          <div className="lib-loading-grid">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="lib-loading-tile">
                <span>Shelf {String(i + 1).padStart(2, "0")}</span>
                <span>Loading standard tables…</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {!loading && error && !domains.length ? (
        <section className="lib-reading-room">
          <div className="lib-in">
            <div className="lib-empty-room">
              <h3>Reference unavailable</h3>
              <p>{error} Reload the page to try loading the bundled IEC, IEEE, and NEC tables again.</p>
            </div>
          </div>
        </section>
      ) : null}

      {!loading && domains.length && !showingResults ? (
        <section className="lib-mosaic-section" aria-label="Browse by topic">
          <div className="lib-in">
            <div className="lib-mosaic-head">
              <h2>Twelve reference shelves</h2>
              <p>Pick a shelf to open its tables, or search directly above. Every value cites its source.</p>
            </div>
          </div>
          <div className="lib-mosaic" role="group" aria-label="Reference shelves">
            {domains.map((d) => {
              const meta = domainMetaOf(d.id);
              const t = themeForSubject(meta.subject);
              return (
                <button
                  key={d.id}
                  type="button"
                  className="lib-shelf-tile"
                  aria-label={`${packLabel(d.id)} · ${d.count} ${d.count === 1 ? "record" : "records"} · ${meta.code}`}
                  aria-pressed={domain === d.id}
                  style={{ "--tile-bg": t.bg, "--tile-on": t.on, "--tile-hi": t.hi }}
                  onMouseEnter={() => setHoveredDomain(d.id)}
                  onMouseLeave={() => setHoveredDomain("")}
                  onClick={() => {
                    setQ("");
                    find(d.id, d.id);
                  }}
                >
                  <div className="lib-shelf-tile-top">
                    <span className="lib-shelf-code">{meta.code}</span>
                    <span className="lib-shelf-count">{d.count}</span>
                  </div>
                  <div className="lib-shelf-art">
                    <DomainDiagram id={d.id} size={64} />
                  </div>
                  <div className="lib-shelf-tile-bottom">
                    <span className="lib-shelf-name">{packLabel(d.id)}</span>
                    <span className="lib-shelf-summary">{meta.summary}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {!loading && showingResults ? (
        <section className="lib-reading-room" aria-label="Reference results">
          <div className="lib-in">
            <div className="lib-shelf-strip lib-scroll" role="group" aria-label="Browse by topic">
              {domains.map((d) => {
                const meta = domainMetaOf(d.id);
                const t = themeForSubject(meta.subject);
                return (
                  <button
                    key={d.id}
                    type="button"
                    className="lib-strip-chip"
                    aria-pressed={domain === d.id}
                    style={{ "--chip-bg": t.bg, "--chip-on": t.on, "--dot-bg": t.bg }}
                    onClick={() => {
                      setQ("");
                      find(d.id, d.id);
                    }}
                  >
                    <span className="lib-strip-dot" aria-hidden="true" />
                    {packLabel(d.id)} · {d.count}
                  </button>
                );
              })}
            </div>

            <div className="lib-reading-top">
              <div className="lib-reading-meta">
                {activeDomainId ? (
                  <span className="lib-reading-badge">{domainMetaOf(activeDomainId).code}</span>
                ) : null}
                <span className="lib-reading-count">
                  {results.length
                    ? `${results.length} matching ${results.length === 1 ? "record" : "records"}`
                    : "No matching records"}
                </span>
              </div>
              <button type="button" className="lib-reset-btn" onClick={resetToShelves}>
                <ArrowLeft size={14} aria-hidden="true" /> All shelves
              </button>
            </div>

            {!results.length && !selected ? (
              <div className="lib-empty-room">
                <h3>No references match that search</h3>
                <p>Try a standard number like IEC 60909, a conductor name like ACSR Zebra, or return to the twelve shelves.</p>
                <button type="button" className="lib-reset-btn" onClick={resetToShelves}>
                  Show all shelves
                </button>
              </div>
            ) : (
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
                {selected ? (
                  <ReferenceRecord record={selected} domain={packLabel(selected.domain) || selected.domain} />
                ) : (
                  <div className="ref-placeholder">
                    Choose a record from the index to inspect its values, tables, and cited sources.
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function Library() {
  const [tab, setTab] = useState("reference");
  const [topbar, setTopbar] = useState(DEFAULT_REF_THEME);

  const handleThemeChange = useCallback((theme) => {
    setTopbar((prev) => (prev.bg === theme.bg && prev.on === theme.on ? prev : theme));
  }, []);

  useTopbarSync(topbar.bg, topbar.on);

  const tabBar = (
    <div className="lib-tablist" role="tablist" aria-label="Library sections">
      <button
        type="button"
        role="tab"
        className="lib-tab"
        aria-selected={tab === "reference"}
        onClick={() => setTab("reference")}
      >
        Reference
      </button>
      <button
        type="button"
        role="tab"
        className="lib-tab"
        aria-selected={tab === "documents"}
        onClick={() => setTab("documents")}
      >
        Your documents
      </button>
    </div>
  );

  return (
    <section className="bc-library library" aria-label="Library">
      {tab === "reference" ? (
        <ReferenceTab tabBar={tabBar} onThemeChange={handleThemeChange} />
      ) : (
        <DocumentsTab tabBar={tabBar} onThemeChange={handleThemeChange} />
      )}
    </section>
  );
}
