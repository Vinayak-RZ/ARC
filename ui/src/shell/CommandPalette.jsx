import { useEffect, useMemo, useState } from "react";
import { Command } from "cmdk";
import {
  BookOpen,
  Bot,
  FlaskConical,
  FolderOpen,
  GraduationCap,
  Home,
  Image,
  LayoutGrid,
  Moon,
  PanelLeft,
  Play,
  Plus,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import { useLayout } from "../store.js";
import { displayTitle } from "../runDisplay.js";
import { applyTheme, resolveTheme } from "./theme.js";
import { isDesktop } from "../workspaces/desktop.js";

const SIDEBAR_TRANSITION_MS = 180;

const NAV = [
  { id: "home", label: "Home", keys: "G H", Icon: Home },
  { id: "learn", label: "Learn", keys: "G E", Icon: GraduationCap },
  { id: "problems", label: "Problems", keys: "G P", Icon: FolderOpen },
  { id: "studio", label: "Studios", keys: "G S", Icon: SlidersHorizontal },
  ...(isDesktop ? [{ id: "workspaces", label: "Workspaces", keys: "", Icon: FolderOpen }] : []),
  { id: "agents", label: "Agents", keys: "G A", Icon: Bot },
  { id: "gallery", label: "Gallery", keys: "G G", Icon: Image },
  { id: "library", label: "Library", keys: "G L", Icon: BookOpen },
  { id: "settings", label: "Settings", keys: "G ,", Icon: Settings },
];

const ACTIONS = [
  { id: "new", label: "New problem", keys: "G N", Icon: Plus },
  { id: "studio", label: "Open in Studio", keys: "G S", Icon: LayoutGrid },
  { id: "lab-rectifier", label: "Open rectifiers lab", keys: "", Icon: FlaskConical },
  { id: "lab-converter", label: "Open DC–DC converters lab", keys: "", Icon: FlaskConical },
  { id: "lab-idmt", label: "Open protection & relays lab", keys: "", Icon: FlaskConical },
  { id: "lab-lead", label: "Open compensators lab", keys: "", Icon: FlaskConical },
  { id: "sidebar", label: "Toggle sidebar", keys: "⌃B", Icon: PanelLeft },
  { id: "theme", label: "Toggle theme", keys: "T", Icon: Moon },
];

export function CommandPalette({ runs, onNavigate }) {
  const open = useLayout((s) => s.commandOpen);
  const setOpen = useLayout((s) => s.setCommandOpen);
  const [query, setQuery] = useState("");
  useEffect(() => {
    function scheduleOpen() {
      const { sidebarLastToggledAt, commandOpen } = useLayout.getState();
      const elapsed = Date.now() - (sidebarLastToggledAt || 0);
      const delay = Math.max(0, SIDEBAR_TRANSITION_MS - elapsed);
      if (commandOpen) {
        setOpen(false);
        return;
      }
      const openNow = () => setOpen(true);
      if (delay > 0) window.setTimeout(openNow, delay);
      else openNow();
    }
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        scheduleOpen();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        useLayout.getState().toggleSidebar();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);
  const problems = useMemo(
    () =>
      runs.slice(0, 20).map((r) => ({
        id: r.id,
        label: displayTitle(r),
      })),
    [runs],
  );
  if (!open) return null;
  return (
    <div className="cmdk-overlay" role="presentation" onClick={() => setOpen(false)}>
      <Command className="cmdk-root" label="Command palette" onClick={(e) => e.stopPropagation()}>
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder="Search or run a command"
          className="cmdk-input-ghost"
        />
        <div className="cmdk-list-wrap">
          <Command.List>
            <Command.Empty>No matches.</Command.Empty>
            <Command.Group heading="Go to">
              {NAV.map((item) => (
                <Command.Item
                  key={item.id}
                  value={`${item.label} ${item.id}`}
                  onSelect={() => {
                    if (item.id === "agents") onNavigate({ view: "settings", tab: "agents" });
                    else onNavigate({ view: item.id });
                    setOpen(false);
                  }}
                >
                  <item.Icon size={16} strokeWidth={1.5} className="cmdk-row-icon" aria-hidden />
                  <span>{item.label}</span>
                  <span className="cmdk-kbd-row">
                    {item.keys.split(/\s+/).map((k) => (
                      <kbd key={k} className="cmdk-kbd">
                        {k}
                      </kbd>
                    ))}
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
            {problems.length > 0 ? (
              <Command.Group heading="Problems">
                {problems.map((item) => (
                  <Command.Item
                    key={item.id}
                    value={`${item.label} ${item.id}`}
                    onSelect={() => {
                      onNavigate({ view: "problems", runId: item.id });
                      setOpen(false);
                    }}
                  >
                    <Play size={16} strokeWidth={1.5} className="cmdk-row-icon" aria-hidden />
                    <span>{item.label}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            ) : null}
            <Command.Group heading="Actions">
              {ACTIONS.map((item) => (
                <Command.Item
                  key={item.id}
                  value={item.label}
                  onSelect={() => {
                    if (item.id === "theme") {
                      const cur = resolveTheme(useLayout.getState().themeMode);
                      const next = cur === "dark" ? "light" : "dark";
                      useLayout.getState().setThemeMode(next);
                      applyTheme(next);
                    } else if (item.id === "sidebar") {
                      useLayout.getState().toggleSidebar();
                    } else if (item.id === "studio") {
                      onNavigate({ view: "studio", tab: "home" });
                    } else if (item.id.startsWith("lab-")) {
                      const lab = item.id.slice(4);
                      onNavigate({ view: "studio", tab: "labs", lab });
                    } else if (item.id === "new") {
                      onNavigate({ view: "home" });
                    }
                    setOpen(false);
                  }}
                >
                  <item.Icon size={16} strokeWidth={1.5} className="cmdk-row-icon" aria-hidden />
                  <span>{item.label}</span>
                  {item.keys ? (
                    <span className="cmdk-kbd-row">
                      {item.keys.split(/\s+/).map((k) => (
                        <kbd key={k} className="cmdk-kbd">
                          {k}
                        </kbd>
                      ))}
                    </span>
                  ) : null}
                </Command.Item>
              ))}
            </Command.Group>
          </Command.List>
        </div>
        <footer className="cmdk-footer cmdk-footer-fade">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>esc close</span>
        </footer>
      </Command>
    </div>
  );
}
