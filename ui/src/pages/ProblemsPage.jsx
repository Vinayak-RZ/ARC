import { useMemo, useState } from "react";
import { displayTitle, subjectTag } from "../runDisplay.js";
import { relativeTime } from "../units/format.js";
import { bcSubject } from "../bcSubject.js";
import { PractiseStage } from "../solve/PractiseStage.jsx";

function titleCaseSubject(s) {
  if (!s) return "Unknown";
  return String(s).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function ProblemsPage({
  runs = [],
  loading = false,
  error = null,
  onOpenProblem,
  onNewProblem,
  onNavigate,
  onReload,
}) {
  const [mode, setMode] = useState("practise");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return runs.filter((run) => {
      const title = displayTitle(run).toLowerCase();
      if (q && !title.includes(q) && !String(run.id).includes(q)) return false;
      if (status === "checked" && run.unchecked) return false;
      if (status === "unchecked" && !run.unchecked) return false;
      return true;
    });
  }, [runs, query, status]);

  const headerPills = (
    <>
      <button
        type="button"
        className={`bc-pr-pill${mode === "practise" ? " is-active" : ""}`}
        onClick={() => setMode("practise")}
      >
        Practise
      </button>
      <button
        type="button"
        className="bc-pr-pill"
        onClick={() => (onNavigate ? onNavigate({ view: "solve" }) : onNewProblem?.())}
      >
        Your own numbers
      </button>
      <button
        type="button"
        className={`bc-pr-pill${mode === "runs" ? " is-active" : ""}`}
        onClick={() => setMode("runs")}
      >
        Saved runs{runs.length ? ` (${runs.length})` : ""}
      </button>
    </>
  );

  const runsPanel =
    mode === "runs" ? (
      <div className="bc-pr-runs">
        <div className="bc-pr-runs-bar">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search saved runs"
            aria-label="Search saved runs"
          />
          {["all", "checked", "unchecked"].map((st) => (
            <button
              key={st}
              type="button"
              className={`bc-pr-btn${status === st ? " main" : ""}`}
              style={{ borderColor: "#1b2430", color: status === st ? "#fff" : "#1b2430", background: status === st ? "#1b2430" : "transparent", minHeight: 44 }}
              onClick={() => setStatus(st)}
            >
              {st === "all" ? `All (${runs.length})` : st === "checked" ? "Verified" : "Unchecked"}
            </button>
          ))}
        </div>
        {loading ? (
          <p>Loading saved runs…</p>
        ) : error ? (
          <p>
            Could not load runs.{" "}
            <button type="button" onClick={onReload} style={{ textDecoration: "underline", background: "none", border: 0, cursor: "pointer", font: "inherit" }}>
              Try again
            </button>
          </p>
        ) : filtered.length === 0 ? (
          <p>No saved runs match. Open a solver from Your own numbers to save a worked solution.</p>
        ) : (
          <div className="bc-pr-run-grid">
            {filtered.map((run) => {
              const subj = subjectTag(run);
              return (
                <button
                  key={run.id}
                  type="button"
                  className="bc-pr-run-tile"
                  data-subject={bcSubject(subj)}
                  onClick={() => onOpenProblem?.(run.id)}
                >
                  <small>
                    {titleCaseSubject(subj)} · {run.unchecked ? "Unchecked" : "Verified"}
                  </small>
                  <strong>{displayTitle(run)}</strong>
                  <small>{run.modified_at ? relativeTime(run.modified_at) : ""}</small>
                </button>
              );
            })}
          </div>
        )}
      </div>
    ) : null;

  return (
    <PractiseStage
      headerPills={headerPills}
      runsPanel={runsPanel}
      onPickKind={(id) => onNavigate?.({ view: "solve", focus: `practice-${id}` })}
    />
  );
}
