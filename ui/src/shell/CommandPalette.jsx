import { useEffect, useMemo, useRef, useState } from "react";
import { Command } from "cmdk";
import {
  BookOpen,
  Compass,
  Bot,
  Calculator,
  FlaskConical,
  FolderOpen,
  GraduationCap,
  Home,
  Image,
  Moon,
  PanelLeft,
  Play,
  Plus,
  Settings,
  Sigma,
  SlidersHorizontal,
} from "lucide-react";
import { useLayout } from "../store.js";
import { displayTitle } from "../runDisplay.js";
import { applyTheme, resolveTheme } from "./theme.js";
import { LESSONS } from "../explore/registry.js";
import { useForms } from "../solve/useForms.js";
import { useRevisionGraph } from "../revision/useRevision.js";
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
  { id: "new", label: "Solve with your own numbers", Icon: Plus },
  { id: "lab-rectifier", label: "Open rectifiers lab", Icon: FlaskConical },
  { id: "lab-converter", label: "Open DC–DC converters lab", Icon: FlaskConical },
  { id: "lab-idmt", label: "Open protection & relays lab", Icon: FlaskConical },
  { id: "lab-lead", label: "Open compensators lab", Icon: FlaskConical },
  { id: "sidebar", label: "Toggle sidebar", keys: "Ctrl B", Icon: PanelLeft },
  { id: "theme", label: "Toggle theme", Icon: Moon },
];

/** Every kind of problem Arc can solve, found by its name or by what it asks for. */
function SolveItems({ shown, onPick }) {
  const { forms } = useForms();
  if (!forms || !shown) return null;
  return (
    <Command.Group heading="Solve">
      {forms.map((f) => (
        <Command.Item key={f.id} value={`solve ${f.id}`} keywords={[f.title, f.subject, ...f.fields.map((x) => x.label)]} onSelect={() => onPick(f.basic ? `practice-${f.id}` : f.id)}>
          <Calculator size={16} strokeWidth={1.5} className="cmdk-row-icon" aria-hidden />
          <span>{f.title}</span>{f.basic ? <span className="cmdk-row-note">Practise</span> : null}
        </Command.Item>
      ))}
    </Command.Group>
  );
}

/** Topics from the revision map. Mounted while the palette is open, so the map is ready by the time a word is typed. */
function TopicItems({ shown, onPick }) {
  const { data } = useRevisionGraph();
  if (!data || !shown) return null;
  return (
    <Command.Group heading="Formulas and topics">
      {data.concepts.map((c) => (
        <Command.Item key={c.id} value={`topic ${c.id}`} keywords={[c.title, ...(c.formulas || []).map((f) => f.label)]} onSelect={() => onPick(c.id)}>
          <Sigma size={16} strokeWidth={1.5} className="cmdk-row-icon" aria-hidden />
          <span>{c.title}</span>
        </Command.Item>
      ))}
    </Command.Group>
  );
}

/** Every typed word must appear somewhere, and a row whose own name has them comes first. `keywords[0]` is that name. */
function matches(value, search, keywords = []) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const name = (keywords[0] || value).toLowerCase();
  const all = [value, ...keywords].join(" ").toLowerCase();
  if (!words.every((w) => all.includes(w))) return 0;
  if (name.startsWith(words[0] || "")) return 1;
  return words.every((w) => name.includes(w)) ? 0.8 : 0.4;
}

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
  const box = useRef(null);
  // Give the focus back to whatever had it.
  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    setQuery("");
    box.current?.querySelector("input")?.focus();
    return () => before?.focus?.();
  }, [open]);
  if (!open) return null;
  const go = (route) => {
    setOpen(false);
    onNavigate(route);
  };
  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === "Tab") {
      e.preventDefault(); // the search box is the only stop; the arrow keys move through the list
      box.current?.querySelector("input")?.focus();
    }
  };
  return (
    <div className="cmdk-overlay" role="presentation" onClick={() => setOpen(false)}>
      <div ref={box} role="dialog" aria-modal="true" aria-label="Search Arc" onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
      <Command className="cmdk-root" label="Search Arc" filter={matches}>
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder="Search lessons, formulas, problems and pages"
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
                </Command.Item>
              ))}
            </Command.Group>
            {query.trim() ? (
                <Command.Group heading="Lessons">
                  {LESSONS.map((l) => (
                    <Command.Item key={l.id} value={`lesson ${l.id}`} keywords={[l.title, l.question, l.covers, l.area, ...l.courses]} onSelect={() => go({ view: "learn", tab: "explore", focus: l.id })}>
                      <Compass size={16} strokeWidth={1.5} className="cmdk-row-icon" aria-hidden />
                      <span>{l.title}</span><span className="cmdk-row-note">{l.covers}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
            ) : null}
            <SolveItems shown={Boolean(query.trim())} onPick={(id) => go({ view: "solve", focus: id })} />
            <TopicItems shown={Boolean(query.trim())} onPick={(id) => go({ view: "learn", tab: "revision", focus: id })} />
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
                    } else if (item.id.startsWith("lab-")) {
                      const lab = item.id.slice(4);
                      onNavigate({ view: "studio", tab: "labs", lab });
                    } else if (item.id === "new") {
                      onNavigate({ view: "solve" });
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
          <span>enter open</span>
          <span>esc close</span>
        </footer>
      </Command>
      </div>
    </div>
  );
}
