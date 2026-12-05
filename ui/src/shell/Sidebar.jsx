import {
  AlertTriangle,
  BookOpen,
  Bot,
  CircleCheck,
  FolderKanban,
  GraduationCap,
  Home,
  LifeBuoy,
  ListChecks,
  Moon,
  Sun,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Workflow,
} from "lucide-react";
import { useLayout } from "../store.js";
import { applyTheme, resolveTheme } from "./theme.js";
import { displayTitle } from "../runDisplay.js";
import { ArcMascot } from "../mascot/index.js";

const PRIMARY = [
  { id: "home", label: "Home", icon: Home },
  { id: "learn", label: "Learn", icon: GraduationCap },
  { id: "workspaces", label: "Workspaces", icon: FolderKanban },
  { id: "problems", label: "Problems", icon: ListChecks },
  { id: "studio", label: "Studios", icon: Workflow },
  { id: "agents", label: "Agents", icon: Bot },
  { id: "library", label: "Library", icon: BookOpen },
];

function statusDot(run) {
  if (run.unchecked) return "unchecked";
  return "checked";
}

export function Sidebar({ runs, onNavigate, onNewProblem, seeding = false, loading = false, settingsTab = "agents" }) {
  const collapsed = useLayout((s) => s.sidebarCollapsed);
  const view = useLayout((s) => s.view);
  const current = useLayout((s) => s.currentRunId);
  const toggle = useLayout((s) => s.toggleSidebar);
  const themeMode = useLayout((s) => s.themeMode);
  const setThemeMode = useLayout((s) => s.setThemeMode);
  const dark = resolveTheme(themeMode) === "dark";
  const recent = [...runs]
    .sort((a, b) => Number(b.modified_at || 0) - Number(a.modified_at || 0))
    .slice(0, 5);
  return (
    <aside
      className={collapsed ? "product-sidebar is-collapsed" : "product-sidebar"}
      aria-label="Main navigation"
    >
      <div className="sidebar-head">
        <ArcMascot className="brand-mark brand-mascot" size={collapsed ? 28 : 32} label="Arc" mode="ambient" live />
        {!collapsed ? (
          <>
            <div className="sidebar-brand-text">
              <strong>Arc</strong>
              <span className="hint">EE Workspace</span>
            </div>
          </>
        ) : null}
        <button
          type="button"
          className="icon-btn"
          title="Toggle sidebar (Ctrl+B)"
          aria-label="Toggle sidebar"
          onClick={toggle}
        >
          {collapsed ? <PanelLeftOpen size={18} strokeWidth={1.5} /> : <PanelLeftClose size={18} strokeWidth={1.5} />}
        </button>
      </div>
      <button
        type="button"
        className="sidebar-new-problem"
        title="New Workspace"
        onClick={onNewProblem}
      >
        <Plus size={18} strokeWidth={1.5} />
        {!collapsed ? <span>New Workspace</span> : null}
      </button>
      <nav className="sidebar-primary">
        {PRIMARY.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            title={collapsed ? label : undefined}
            className="sidebar-nav-item"
            aria-label={collapsed ? label : undefined}
            aria-current={
              id === "agents"
                ? view === "settings" && settingsTab === "agents"
                  ? "page"
                  : undefined
                : view === id
                  ? "page"
                  : undefined
            }
            onClick={() =>
              id === "agents" ? onNavigate({ view: "settings", tab: "agents" }) : onNavigate({ view: id })
            }
          >
            <Icon size={18} strokeWidth={1.5} aria-hidden />
            {!collapsed ? <span>{label}</span> : null}
          </button>
        ))}
      </nav>
      {!collapsed ? (
        <div className="sidebar-recent">
          <p className="sidebar-section-label">Recent</p>
          {loading && recent.length === 0 ? <p className="hint">Loading…</p> : null}
          {!loading && seeding && recent.length === 0 ? <p className="hint">Preparing samples…</p> : null}
          {!loading && !seeding && recent.length === 0 ? <p className="hint">No problems yet.</p> : null}
          {recent.map((run) => (
            <button
              key={run.id}
              type="button"
              className="sidebar-recent-item"
              title={displayTitle(run)}
              aria-current={current === run.id ? "true" : undefined}
              onClick={() => onNavigate({ view: "problems", runId: run.id })}
            >
              <span className={`subject-dot ${statusDot(run)}`} aria-hidden="true" />
              <span className="sidebar-recent-title">
                {displayTitle(run)}
                {run.sample ? <span className="sample-badge">Sample</span> : null}
              </span>
              <span className="sidebar-recent-status" aria-hidden="true">
                {run.unchecked ? (
                  <AlertTriangle size={16} strokeWidth={1.5} />
                ) : (
                  <CircleCheck size={16} strokeWidth={1.5} />
                )}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      <footer className="sidebar-foot">
        <button
          type="button"
          className="sidebar-nav-item"
          title={dark ? "Switch to light" : "Switch to dark"}
          aria-label={dark ? "Switch to light" : "Switch to dark"}
          onClick={() => {
            const next = dark ? "light" : "dark";
            setThemeMode(next);
            applyTheme(next);
          }}
        >
          {dark ? <Moon size={18} strokeWidth={1.5} /> : <Sun size={18} strokeWidth={1.5} />}
          {!collapsed ? <span>{dark ? "Dark" : "Light"}</span> : null}
        </button>
        <button
          type="button"
          className="sidebar-nav-item"
          aria-current={view === "settings" ? "page" : undefined}
          onClick={() => onNavigate({ view: "settings" })}
        >
          <Settings size={18} strokeWidth={1.5} />
          {!collapsed ? <span>Settings</span> : null}
        </button>
        <a className="sidebar-nav-item" href="https://github.com/Vinayak-RZ/ARC" target="_blank" rel="noreferrer" title="Help">
          <LifeBuoy size={18} strokeWidth={1.5} />
          {!collapsed ? <span>Help</span> : null}
        </a>
      </footer>
    </aside>
  );
}
