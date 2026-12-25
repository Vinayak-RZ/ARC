import { Moon, Search, Sun } from "lucide-react";
import { displayTitle } from "../runDisplay.js";
import { STUDIO_WORKSPACES } from "../studio-engine/catalog.js";
import { LAB_TITLES } from "../studio-engine/labs/registry.js";
import { useLayout } from "../store.js";
import { applyTheme, useResolvedTheme } from "./theme.js";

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

/** Search, light/dark switch and repository link, on every page. The icon shows what a click gives you. */
function TopBarActions() {
  const themeMode = useLayout((s) => s.themeMode);
  const setThemeMode = useLayout((s) => s.setThemeMode);
  const next = useResolvedTheme(themeMode) === "dark" ? "light" : "dark";
  const label = `Switch to ${next}`;
  const Icon = next === "dark" ? Moon : Sun;
  return (
    <div className="app-topbar-actions">
      <button type="button" className="app-topbar-icon" title="Search (Ctrl K)" aria-label="Search" aria-keyshortcuts="Control+K Meta+K" onClick={() => useLayout.getState().setCommandOpen(true)}>
        <Search size={18} strokeWidth={1.5} aria-hidden />
      </button>
      <a className="app-topbar-icon" href="https://github.com/Vinayak-RZ/ARC" target="_blank" rel="noreferrer" title="Arc on GitHub" aria-label="Arc on GitHub (opens in a new tab)">
        <svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden="true">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
        </svg>
      </a>
      <button
        type="button"
        className="app-topbar-icon"
        title={label}
        aria-label={label}
        onClick={() => {
          setThemeMode(next);
          applyTheme(next);
        }}
      >
        <Icon size={18} strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  );
}

/** Route-owned left breadcrumb; center/right are portal hosts for Circuit Studio. */
export function AppTopBar({ onNavigate, runMeta }) {
  const view = useLayout((s) => s.view);
  const learnSubjectId = useLayout((s) => s.learnSubjectId);
  const studioTab = useLayout((s) => s.studioTab) || "home";
  const studioLab = useLayout((s) => s.studioLab);
  const practising = useLayout((s) => s.view === "solve" && Boolean(s.revisionFocus?.startsWith("practice")));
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
  } else if (view === "solve") {
    crumb = (
      <Crumb>
        <CrumbLink onClick={() => onNavigate({ view: "problems" })}>Problems</CrumbLink>
        <CrumbSep />
        <span className="breadcrumb-current">{practising ? "Practise" : "Solve"}</span>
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
        ? LAB_TITLES[studioLab] || "Lab"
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
  } else if (view === "agents") {
    crumb = (
      <Crumb>
        <span className="breadcrumb-current">Agents</span>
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
      <div className="app-topbar-end">
        <div className="app-topbar-right" id="arc-topbar-right" />
        <TopBarActions />
      </div>
    </header>
  );
}
