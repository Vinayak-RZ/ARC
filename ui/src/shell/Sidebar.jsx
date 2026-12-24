import {
  BookOpen,
  Bot,
  FolderOpen,
  GraduationCap,
  Home,
  ListChecks,
  Moon,
  Settings,
  Sun,
  Workflow,
} from "lucide-react";
import { useLayout } from "../store.js";
import { applyTheme, resolveTheme } from "./theme.js";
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

/** Permanent desktop icon rail (54px). Recents stay on Home / Cmd+K. */
export function Sidebar({ onNavigate, settingsTab = "agents" }) {
  const view = useLayout((s) => s.view);
  const themeMode = useLayout((s) => s.themeMode);
  const setThemeMode = useLayout((s) => s.setThemeMode);
  const dark = resolveTheme(themeMode) === "dark";

  return (
    <aside className="product-sidebar product-icon-rail" aria-label="Main navigation">
      <button
        type="button"
        className="sidebar-brand-btn"
        title="Home"
        aria-label="Arc home"
        onClick={() => onNavigate({ view: "home" })}
      >
        <ArcMascot className="brand-mark brand-mascot" size={28} label="Arc" mode="ambient" live />
      </button>
      <nav className="sidebar-primary">
        {PRIMARY.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            title={label}
            className="sidebar-nav-item"
            aria-label={label}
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
          </button>
        ))}
      </nav>
      <footer className="sidebar-foot">
        <button
          type="button"
          className="sidebar-nav-item"
          title="Settings"
          aria-label="Settings"
          aria-current={view === "settings" && settingsTab !== "agents" ? "page" : undefined}
          onClick={() => onNavigate({ view: "settings", tab: "appearance" })}
        >
          <Settings size={18} strokeWidth={1.5} aria-hidden />
        </button>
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
          {dark ? <Moon size={18} strokeWidth={1.5} aria-hidden /> : <Sun size={18} strokeWidth={1.5} aria-hidden />}
        </button>
      </footer>
    </aside>
  );
}
