import { SlidersHorizontal } from "lucide-react";
import { subjectTag, displayTitle } from "../runDisplay.js";
import { relativeTime } from "../units/format.js";
import { useLayout } from "../store.js";
import { ArcMascot } from "../mascot/index.js";

export function ProblemHeader({ runMeta, data, onNavigate, onRunAgain, runAgainPrimary }) {
  const subject = runMeta?.subject || subjectTag(runMeta || {});
  const title = displayTitle({ ...runMeta, title: data?.title, recipe_id: runMeta?.recipe_id });
  const updated = relativeTime(runMeta?.modified_at);
  const drawer = useLayout((s) => s.parametersOpen);
  const setDrawer = useLayout((s) => s.setParametersOpen);
  const agentEditing = useLayout((s) => s.agentEditing);
  const go = onNavigate || (() => {});
  const runAgainClass = runAgainPrimary ? "button-primary button-compact" : "button-secondary button-compact";

  return (
    <header className="page-header problem-header">
      <nav className="page-crumb" aria-label="Breadcrumb">
        <button type="button" className="breadcrumb-link" onClick={() => go({ view: "problems" })}>
          Problems
        </button>
        <span className="breadcrumb-sep" aria-hidden>
          /
        </span>
        <span className="breadcrumb-current">{title}</span>
      </nav>
      <div className="page-header-row">
        <div className="page-header-copy">
          <p className="problem-eyebrow">{String(subject).toUpperCase()}</p>
          <h1 className="problem-display-title">{title}</h1>
          <p className="problem-meta">
            Made by Agent · Updated {updated}
            {agentEditing ? (
              <span className="presence-inline">
                <ArcMascot className="topbar-mascot" size={22} mode="thinking" label="Agent busy" />
                Agent editing
              </span>
            ) : null}
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="button-secondary button-compact" onClick={() => go({ view: "studio" })}>
            Open in Studio
          </button>
          <button
            type="button"
            className={
              drawer
                ? "button-secondary button-compact is-active topbar-params-toggle"
                : "button-secondary button-compact topbar-params-toggle"
            }
            aria-pressed={drawer ? "true" : "false"}
            onClick={() => setDrawer(!drawer)}
          >
            <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden />
            Parameters
          </button>
          {onRunAgain ? (
            <button type="button" className={runAgainClass} onClick={onRunAgain}>
              Run again
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
