import {
  BookOpen,
  Bot,
  FolderOpen,
  GraduationCap,
  Home,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Workflow,
} from "lucide-react";
import { sidebarShut, useLayout } from "../store.js";
import { ArcMascot } from "../mascot/index.js";
import { isDesktop } from "../workspaces/desktop.js";

const PRIMARY = [
  { id: "home", label: "Home", icon: Home },
  { id: "learn", label: "Learn", icon: GraduationCap },
  { id: "problems", label: "Problems", icon: ListChecks },
  { id: "studio", label: "Studios", icon: Workflow },
  ...(isDesktop ? [{ id: "workspaces", label: "Workspaces", icon: FolderOpen }] : []),
  { id: "agents", label: "Agents", icon: Bot },
  { id: "library", label: "Library", icon: BookOpen },
];

/** Named navigation (200px) that collapses to an icon rail (54px). Ctrl/Cmd+B toggles it. */
export function Sidebar({ onNavigate, settingsTab = "agents" }) {
  const view = useLayout((s) => s.view);
  const collapsed = useLayout(sidebarShut);
  const toggleSidebar = useLayout((s) => s.toggleSidebar);
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  // Labels stay in the DOM when collapsed, so names reach screen readers; the tooltip is for sighted users.
  const tip = (label) => (collapsed ? label : undefined);

  return (
    <aside className="product-sidebar product-icon-rail" aria-label="Main navigation">
      <div className="sidebar-head">
        <button
          type="button"
          className="sidebar-brand-btn"
          title={tip("Home")}
          aria-label="Arc home"
          onClick={() => onNavigate({ view: "home" })}
        >
          <span className="bc-sidebar-logo"><ArcMascot className="brand-mark brand-mascot" size={24} label="Arc" mode="ambient" live /></span>
          <span className="sidebar-label sidebar-brand-name">Arc</span>
        </button>
        <button
          type="button"
          className="sidebar-toggle"
          title={`${toggleLabel} (Ctrl+B)`}
          aria-label={toggleLabel}
          aria-expanded={!collapsed}
          onClick={toggleSidebar}
        >
          <ToggleIcon size={18} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      <nav className="sidebar-primary">
        {PRIMARY.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            title={tip(label)}
            className="sidebar-nav-item"
            aria-current={
              id === "agents"
                ? view === "settings" && settingsTab === "agents"
                  ? "page"
                  : undefined
                : view === id || (view === "solve" && id === "problems")
                  ? "page"
                  : undefined
            }
            onClick={() =>
              id === "agents" ? onNavigate({ view: "settings", tab: "agents" }) : onNavigate({ view: id })
            }
          >
            <Icon size={18} strokeWidth={1.5} aria-hidden />
            <span className="sidebar-label">{label}</span>
          </button>
        ))}
      </nav>
      <footer className="sidebar-foot">
        <button
          type="button"
          className="sidebar-nav-item"
          title={tip("Settings")}
          aria-current={view === "settings" && settingsTab !== "agents" ? "page" : undefined}
          onClick={() => onNavigate({ view: "settings", tab: "appearance" })}
        >
          <Settings size={18} strokeWidth={1.5} aria-hidden />
          <span className="sidebar-label">Settings</span>
        </button>
      </footer>
    </aside>
  );
}
