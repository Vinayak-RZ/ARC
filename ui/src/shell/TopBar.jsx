import { SlidersHorizontal, MoreHorizontal } from "lucide-react";
import { useLayout } from "../store.js";
import { displayTitle } from "../runDisplay.js";
import { ArcMascot } from "../mascot/index.js";
import { LAB_CATEGORIES, STUDIO_WORKSPACES } from "../studio-engine/catalog.js";

const VIEW_LABEL = {
  home: "Home",
  problems: "Problems",
  studio: "Studio",
  gallery: "Gallery",
  library: "Library",
  learn: "Learn",
  settings: "Settings",
};

function studioWorkspaceLabel(tab) {
  return STUDIO_WORKSPACES.find((w) => w.tab === tab)?.title || null;
}

function studioLabLabel(labId) {
  return LAB_CATEGORIES.find((c) => c.labId === labId)?.title || labId || "Lab";
}

export function TopBar({ runMeta, runTitle, onPrimaryAction, primaryLabel, runAgainPrimary, onNavigate }) {
  const view = useLayout((s) => s.view);
  const id = useLayout((s) => s.currentRunId);
  const drawer = useLayout((s) => s.parametersOpen);
  const setDrawer = useLayout((s) => s.setParametersOpen);
  const agentEditing = useLayout((s) => s.agentEditing);
  const studioTab = useLayout((s) => s.studioTab) || "home";
  const studioLab = useLayout((s) => s.studioLab);
  const go = onNavigate || (() => {});
  const crumbs = [];

  if (view === "studio" && studioTab !== "home") {
    crumbs.push({ label: "Studio", go: { view: "studio", tab: "home", lab: null }, clickable: true });
    if (studioTab === "labs") {
      crumbs.push({ label: studioLabLabel(studioLab), go: null, clickable: false });
    } else {
      crumbs.push({
        label: studioWorkspaceLabel(studioTab) || studioTab,
        go: null,
        clickable: false,
      });
    }
  } else if (view !== "home" && view !== "studio") {
    // Playbook §3.1: do not repeat the page name in the top bar on Home / Studio home.
    crumbs.push({
      label: VIEW_LABEL[view] || "Arc",
      go: { view },
      clickable: Boolean(id && view === "problems"),
    });
    if (view === "problems" && id && runMeta) {
      crumbs.push({
        label: displayTitle({ ...runMeta, title: runTitle || runMeta.title }),
        go: null,
        clickable: false,
      });
    }
  }

  const showParams = view === "problems" && Boolean(id);
  const runAgainClass = runAgainPrimary ? "button-primary button-compact" : "button-secondary button-compact";
  return (
    <header className="product-topbar">
      {crumbs.length ? (
        <nav className="breadcrumb" aria-label="Breadcrumb">
          {crumbs.map((c, i) => (
            <span key={`${c.label}-${i}`}>
              {i > 0 ? <span className="breadcrumb-sep">/</span> : null}
              {c.clickable ? (
                <button type="button" className="breadcrumb-link" onClick={() => go(c.go || { view: "problems" })}>
                  {c.label}
                </button>
              ) : (
                <span className={i === crumbs.length - 1 ? "breadcrumb-current" : ""}>{c.label}</span>
              )}
            </span>
          ))}
        </nav>
      ) : (
        <div className="breadcrumb" aria-hidden="true" />
      )}
      <div className="topbar-actions">
        {agentEditing ? (
          <>
            <ArcMascot className="topbar-mascot" size={28} mode="thinking" label="Agent busy" />
            <span className="presence-chip">Agent editing</span>
          </>
        ) : null}
        {showParams ? (
          <>
            <button type="button" className="button-secondary button-compact" onClick={() => go({ view: "studio" })}>
              Open in Studio
            </button>
            <button
              type="button"
              className={drawer ? "button-secondary button-compact is-active topbar-params-toggle" : "button-secondary button-compact topbar-params-toggle"}
              aria-pressed={drawer ? "true" : "false"}
              onClick={() => setDrawer(!drawer)}
            >
              <SlidersHorizontal size={16} strokeWidth={1.5} />
              Parameters
            </button>
            {primaryLabel ? (
              <button type="button" className={runAgainClass} onClick={onPrimaryAction}>
                {primaryLabel}
              </button>
            ) : null}
            <button type="button" className="button-secondary button-compact" aria-label="More actions">
              <MoreHorizontal size={16} />
            </button>
          </>
        ) : view === "problems" && !id ? (
          <button type="button" className="button-primary button-compact" onClick={() => go({ view: "home" })}>
            New problem
          </button>
        ) : null}
      </div>
    </header>
  );
}
