import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { displayTitle, subjectTag } from "../runDisplay.js";
import { relativeTime } from "../units/format.js";
import { MascotState } from "../components/MascotState.jsx";

const STATUS_CHIPS = [
  { id: "all", label: "All" },
  { id: "checked", label: "Checked" },
  { id: "unchecked", label: "Unchecked" },
];

function timeGroup(ts) {
  const delta = Date.now() / 1000 - Number(ts || 0);
  if (delta < 86400) return "Today";
  if (delta < 86400 * 7) return "This week";
  return "Earlier";
}

function titleCaseSubject(s) {
  if (!s) return "Unknown";
  return String(s)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function ProblemsPage({
  runs,
  loading,
  error,
  onOpenProblem,
  onTryExample,
  onReload,
  seeding = false,
  onNewProblem,
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [madeByFilter, setMadeByFilter] = useState("all");
  const searchRef = useRef(null);

  useEffect(() => {
    function onKey(e) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || e.target?.isContentEditable) return;
      e.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const counts = useMemo(
    () => ({
      all: runs.length,
      checked: runs.filter((r) => !r.unchecked).length,
      unchecked: runs.filter((r) => r.unchecked).length,
    }),
    [runs],
  );
  const subjects = useMemo(() => {
    const set = new Set(runs.map((r) => r.subject || subjectTag(r)).filter(Boolean));
    return ["all", ...[...set].sort()];
  }, [runs]);
  const madeByOptions = useMemo(() => {
    const set = new Set(runs.map((r) => r.made_by || "Agent").filter(Boolean));
    return ["all", ...[...set].sort()];
  }, [runs]);
  const filtered = useMemo(() => {
    return runs.filter((run) => {
      const title = displayTitle(run).toLowerCase();
      const q = query.toLowerCase();
      if (q && !title.includes(q) && !String(run.id).includes(q)) return false;
      if (status === "checked" && run.unchecked) return false;
      if (status === "unchecked" && !run.unchecked) return false;
      const subj = run.subject || subjectTag(run);
      if (subjectFilter !== "all" && subj !== subjectFilter) return false;
      const made = run.made_by || "Agent";
      if (madeByFilter !== "all" && made !== madeByFilter) return false;
      return true;
    });
  }, [runs, query, status, subjectFilter, madeByFilter]);
  const groups = useMemo(() => {
    const m = new Map();
    // Same title + subject + status inside one time group is one row ("×N"); newest first, so the
    // first run seen is the one to open.
    const newestFirst = [...filtered].sort((a, b) => Number(b.modified_at || 0) - Number(a.modified_at || 0));
    for (const run of newestFirst) {
      const g = timeGroup(run.modified_at);
      if (!m.has(g)) m.set(g, new Map());
      const key = [displayTitle(run), run.subject || subjectTag(run), run.unchecked].join("|");
      const rows = m.get(g);
      if (rows.has(key)) rows.get(key).repeats += 1;
      else rows.set(key, { run, repeats: 1 });
    }
    return [...m.entries()].map(([g, rows]) => [g, [...rows.values()]]);
  }, [filtered]);

  if (loading) {
    return (
      <div className="problems-page problems-loading" aria-busy="true">
        <div className="problems-toolbar problems-toolbar-skeleton" aria-hidden="true">
          <div className="problems-skeleton-row problems-skeleton-search" />
          <div className="problems-skeleton-row problems-skeleton-chip" />
        </div>
        <div className="problems-skeleton" aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="problems-skeleton-row" />
          ))}
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="problems-page problems-error problems-centered">
        <MascotState
          kind="error"
          title="Problems did not load"
          message="Check that the Arc server is running, then try again."
          actionLabel="Try again"
          onAction={onReload}
        />
        <details>
          <summary>Details</summary>
          <p className="hint">{String(error)}</p>
        </details>
      </div>
    );
  }
  if (seeding && runs.length === 0) {
    return (
      <div className="problems-page problems-empty problems-centered">
        <MascotState
          kind="loading"
          title="Preparing sample problems…"
          message="Arc is running a few curated checks so the lab is not empty."
        />
      </div>
    );
  }
  if (runs.length === 0) {
    return (
      <div className="problems-page problems-empty problems-centered">
        <MascotState
          kind="empty"
          title="No problems yet"
          message="Try an example to see Arc check an answer."
          actionLabel="Try an example"
          onAction={onTryExample}
        />
      </div>
    );
  }
  return (
    <div className="page-column problems-page">
      <header className="page-header page-header-row">
        <div className="page-header-copy">
          <p className="home-lede">Every saved run in this lab, checked and unchecked.</p>
        </div>
        {onNewProblem ? (
          <div className="page-header-actions">
            <button type="button" className="button-primary button-compact" onClick={onNewProblem}>
              New problem
            </button>
          </div>
        ) : null}
      </header>
      <div className="problems-toolbar">
        <div className="problems-search-wrap">
          <label className="visually-hidden" htmlFor="problems-search">
            Search problems
          </label>
          <input
            id="problems-search"
            ref={searchRef}
            className="run-search"
            type="search"
            placeholder="Search problems"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-keyshortcuts="/"
          />
          <kbd className="search-kbd" aria-hidden="true">
            /
          </kbd>
        </div>
        <div className="gallery-filters" role="group" aria-label="Status">
          {STATUS_CHIPS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className="gallery-filter-chip"
              aria-pressed={status === id ? "true" : "false"}
              onClick={() => setStatus(id)}
            >
              {label} ({counts[id]})
            </button>
          ))}
        </div>
        <label className="problems-select-label">
          <span className="hint">Subject</span>
          <select
            className="problems-select"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter by subject"
          >
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? "All subjects" : titleCaseSubject(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="problems-select-label">
          <span className="hint">Made by</span>
          <select
            className="problems-select"
            value={madeByFilter}
            onChange={(e) => setMadeByFilter(e.target.value)}
            aria-label="Filter by author"
          >
            {madeByOptions.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? "Anyone" : s}
              </option>
            ))}
          </select>
        </label>
      </div>
      {groups.map(([label, items]) => (
        <section key={label} className="problems-group">
          <h2 className="run-group-title">{label}</h2>
          <table className="problems-table">
            <colgroup>
              <col className="col-title" />
              <col className="col-subject" />
              <col className="col-status" />
              <col className="col-made" />
              <col className="col-updated" />
              <col className="col-actions" />
            </colgroup>
            <thead>
              <tr>
                <th>Title</th>
                <th>Subject</th>
                <th>Status</th>
                <th>Made by</th>
                <th>Updated</th>
                <th className="problems-actions-col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ run, repeats }) => (
                <tr key={run.id} className="problems-row">
                  <td>
                    <button
                      type="button"
                      className="problems-row-title"
                      onClick={() => onOpenProblem(run.id)}
                    >
                      {displayTitle(run)}
                      {run.sample ? <span className="sample-badge">Sample</span> : null}
                      {repeats > 1 ? (
                        <span className="problems-repeat" title={`${repeats} runs of this problem; opens the latest`}>
                          ×{repeats}
                        </span>
                      ) : null}
                    </button>
                  </td>
                  <td>
                    <span className="subject-tag">{titleCaseSubject(run.subject || subjectTag(run))}</span>
                  </td>
                  <td>
                    <span className={run.unchecked ? "status-badge unchecked" : "status-badge checked"}>
                      {run.unchecked ? "Unchecked" : "Checked"}
                    </span>
                  </td>
                  <td className="hint">{run.made_by || "Agent"}</td>
                  <td className="hint">{relativeTime(run.modified_at)}</td>
                  <td className="problems-row-actions">
                    <button
                      type="button"
                      className="row-action-quiet"
                      aria-label={`Open ${displayTitle(run)}`}
                      onClick={() => onOpenProblem(run.id)}
                    >
                      <ArrowUpRight size={16} strokeWidth={1.5} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
