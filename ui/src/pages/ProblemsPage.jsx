import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { displayTitle, subjectTag } from "../runDisplay.js";
import { relativeTime } from "../units/format.js";
import { MascotState } from "../components/MascotState.jsx";
import { PageHeader } from "../components/PageHeader.jsx";

const STATUS_CHIPS = [
  { id: "all", label: "All" },
  { id: "checked", label: "Verified" },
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
    const set = new Set(runs.map((r) => subjectTag(r)).filter(Boolean));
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
      const subj = subjectTag(run);
      if (subjectFilter !== "all" && subj !== subjectFilter) return false;
      const made = run.made_by || "Agent";
      if (madeByFilter !== "all" && made !== madeByFilter) return false;
      return true;
    });
  }, [runs, query, status, subjectFilter, madeByFilter]);
  // Grouped by time. Inside a group, one row per problem (title + subject) showing the latest
  // run's status and a ×N count; opening it opens the latest run.
  const groups = useMemo(() => {
    const m = new Map();
    const newestFirst = [...filtered].sort((x, y) => Number(y.modified_at || 0) - Number(x.modified_at || 0));
    for (const run of newestFirst) {
      const g = timeGroup(run.modified_at);
      if (!m.has(g)) m.set(g, new Map());
      const key = [displayTitle(run), subjectTag(run)].join("|");
      const rows = m.get(g);
      if (rows.has(key)) rows.get(key).repeats += 1;
      else rows.set(key, { run, repeats: 1 });
    }
    return [...m.entries()].map(([g, rows]) => [g, [...rows.values()]]);
  }, [filtered]);
  const showMadeBy = madeByOptions.length > 2;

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
      <PageHeader
        title="Problems"
      />
      <div className="rv-toolbar">
        <div className="rv-search">
          <label className="visually-hidden" htmlFor="problems-search">
            Search problems
          </label>
          <input
            id="problems-search"
            ref={searchRef}
            className="rv-field"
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
        <div className="rv-segmented" role="group" aria-label="Status">
          {STATUS_CHIPS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={status === id ? "true" : "false"} onClick={() => setStatus(id)}>
              {label} <span className="rv-count">{counts[id]}</span>
            </button>
          ))}
        </div>
        <select className="rv-field rv-select" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} aria-label="Filter by subject">
          {subjects.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All subjects" : titleCaseSubject(s)}
            </option>
          ))}
        </select>
        {showMadeBy ? (
          <select className="rv-field rv-select" value={madeByFilter} onChange={(e) => setMadeByFilter(e.target.value)} aria-label="Filter by author">
            {madeByOptions.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? "Anyone" : s}
              </option>
            ))}
          </select>
        ) : null}
        {onNewProblem ? (
          <button type="button" className="button-primary rv-btn rv-toolbar-end" onClick={onNewProblem}>
            New problem
          </button>
        ) : null}
      </div>
      <table className="problems-table">
        <colgroup>
          <col className="col-title" />
          <col className="col-subject" />
          <col className="col-status" />
          {showMadeBy ? <col className="col-made" /> : null}
          <col className="col-updated" />
          <col className="col-actions" />
        </colgroup>
        <thead>
          <tr>
            <th>Title</th>
            <th>Subject</th>
            <th>Status</th>
            {showMadeBy ? <th>Made by</th> : null}
            <th>Updated</th>
            <th className="problems-actions-col">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        {groups.map(([label, items]) => (
        <tbody key={label}>
          <tr className="problems-group-row">
            <th colSpan={showMadeBy ? 6 : 5} scope="colgroup">{label} <span className="problems-group-count">{items.length}</span></th>
          </tr>
          {items.map(({ run, repeats }) => (
            <tr key={run.id} className="problems-row">
              <td>
                <button type="button" className="problems-row-title" onClick={() => onOpenProblem(run.id)}>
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
                <span className="subject-tag" data-subject={subjectTag(run)}>{titleCaseSubject(subjectTag(run))}</span>
              </td>
              <td>
                <span className={run.unchecked ? "status-badge unchecked" : "status-badge checked"}>
                  {run.unchecked ? "Unchecked" : "Verified"}
                </span>
              </td>
              {showMadeBy ? <td className="hint">{run.made_by || "Agent"}</td> : null}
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
        ))}
      </table>
    </div>
  );
}
