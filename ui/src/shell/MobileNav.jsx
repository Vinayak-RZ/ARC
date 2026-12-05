import {
  BookOpen,
  FolderKanban,
  GraduationCap,
  Home,
  ListChecks,
  Workflow,
} from "lucide-react";
import { useLayout } from "../store.js";

const ITEMS = [
  { id: "home", label: "Home", icon: Home },
  { id: "learn", label: "Learn", icon: GraduationCap },
  { id: "workspaces", label: "Workspaces", icon: FolderKanban },
  { id: "problems", label: "Problems", icon: ListChecks },
  { id: "studio", label: "Studios", icon: Workflow },
  { id: "library", label: "Library", icon: BookOpen },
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
          aria-current={view === id ? "page" : undefined}
          onClick={() => onNavigate({ view: id })}
        >
          <Icon size={20} strokeWidth={1.5} aria-hidden />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
