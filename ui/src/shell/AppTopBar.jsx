import { displayTitle } from "../runDisplay.js";
import { STUDIO_WORKSPACES } from "../studio-engine/catalog.js";
import { LAB_REGISTRY } from "../studio-engine/labs/registry.js";
import { useLayout } from "../store.js";

function Crumb({ children }) {
  return (
    <nav className="app-topbar-crumb" aria-label="Breadcrumb">
      {children}
    </nav>
  );
}

function CrumbLink({ onClick, children }) {
  return (
    <button type="button" className="breadcrumb-link" onClick={onClick}>
      {children}
    </button>
  );
}

function CrumbSep() {
  return (
    <span className="breadcrumb-sep" aria-hidden>
      /
    </span>
  );
}

/** Route-owned left breadcrumb; center/right are portal hosts for Circuit Studio. */
export function AppTopBar({ onNavigate, runMeta }) {
  const view = useLayout((s) => s.view);
  const learnSubjectId = useLayout((s) => s.learnSubjectId);
  const studioTab = useLayout((s) => s.studioTab) || "home";
  const studioLab = useLayout((s) => s.studioLab);
  const currentRunId = useLayout((s) => s.currentRunId);
  const openWorkspace = useLayout((s) => s.openWorkspace);
  const setOpenWorkspace = useLayout((s) => s.setOpenWorkspace);

  let crumb = null;
  if (view === "home") {
    crumb = (
      <Crumb>
        <span className="breadcrumb-current">Home</span>
      </Crumb>
    );
  } else if (view === "learn" && learnSubjectId) {
    crumb = (
      <Crumb>
        <CrumbLink onClick={() => onNavigate({ view: "learn" })}>Learn</CrumbLink>
        <CrumbSep />
        <span className="breadcrumb-current">{String(learnSubjectId).toUpperCase()}</span>
      </Crumb>
    );
  } else if (view === "learn") {
    crumb = (
      <Crumb>
        <span className="breadcrumb-current">Learn</span>
      </Crumb>
    );
  } else if (view === "workspaces" && openWorkspace) {
    crumb = (
      <Crumb>
        <CrumbLink onClick={() => setOpenWorkspace(null)}>Workspaces</CrumbLink>
        <CrumbSep />
        <span className="breadcrumb-current">{openWorkspace.name}</span>
      </Crumb>
    );
  } else if (view === "workspaces") {
    crumb = (
      <Crumb>
        <span className="breadcrumb-current">Workspaces</span>
      </Crumb>
    );
  } else if (view === "problems" && currentRunId) {
    crumb = (
      <Crumb>
        <CrumbLink onClick={() => onNavigate({ view: "problems" })}>Problems</CrumbLink>
        <CrumbSep />
        <span className="breadcrumb-current">{displayTitle(runMeta || { id: currentRunId })}</span>
      </Crumb>
    );
  } else if (view === "problems") {
    crumb = (
      <Crumb>
        <span className="breadcrumb-current">Problems</span>
      </Crumb>
    );
  } else if (view === "studio") {
    const inWorkspace = studioTab !== "home" && studioTab !== "diagrams";
    const workspaceTitle =
      studioTab === "labs"
        ? LAB_REGISTRY.find((l) => l.id === studioLab)?.title || studioLab || "Lab"
        : STUDIO_WORKSPACES.find((w) => w.tab === (studioTab === "timing" ? "digital" : studioTab))?.title || studioTab;
    if (inWorkspace) {
      crumb = (
        <Crumb>
          <CrumbLink onClick={() => onNavigate({ view: "studio", tab: "home" })}>Studios</CrumbLink>
          <CrumbSep />
          <span className="breadcrumb-current">{workspaceTitle}</span>
        </Crumb>
      );
    } else {
      crumb = (
        <Crumb>
          <span className="breadcrumb-current">Studios</span>
        </Crumb>
      );
    }
  } else if (view === "library" || view === "gallery") {
    crumb = (
      <Crumb>
        <span className="breadcrumb-current">Library</span>
      </Crumb>
    );
  } else if (view === "settings") {
    crumb = (
      <Crumb>
        <span className="breadcrumb-current">Settings</span>
      </Crumb>
    );
  } else {
    crumb = (
      <Crumb>
        <span className="breadcrumb-current">Arc</span>
      </Crumb>
    );
  }

  return (
    <header className="app-topbar" aria-label="Page">
      <div className="app-topbar-left">{crumb}</div>
      <div className="app-topbar-center" id="arc-topbar-center" />
      <div className="app-topbar-right" id="arc-topbar-right" />
    </header>
  );
}
