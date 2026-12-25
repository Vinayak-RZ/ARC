import {
  BookOpen,
  Bot,
  FolderOpen,
  GraduationCap,
  Home,
  ListChecks,
  Settings,
  Workflow,
} from "lucide-react";
import { useLayout } from "../store.js";
import { isDesktop } from "../workspaces/desktop.js";

const ITEMS = [
  { id: "home", label: "Home", icon: Home },
  { id: "learn", label: "Learn", icon: GraduationCap },
  { id: "problems", label: "Problems", icon: ListChecks },
  { id: "studio", label: "Studios", icon: Workflow },
  ...(isDesktop ? [{ id: "workspaces", label: "Workspaces", icon: FolderOpen }] : []),
  { id: "agents", label: "Agents", icon: Bot },
  { id: "library", label: "Library", icon: BookOpen },
  { id: "settings", label: "Settings", icon: Settings },
];

export function MobileNav({ onNavigate }) {
  const view = useLayout((s) => s.view);
  return (
    <nav className="mobile-bottom-nav" aria-label="Primary">
      {ITEMS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className="mobile-bottom-nav-item"
          aria-current={view === id || (view === "solve" && id === "problems") ? "page" : undefined}
          onClick={() => onNavigate({ view: id })}
        >
          <Icon size={20} strokeWidth={1.5} aria-hidden />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
