import { create } from "zustand";
import { getProfile } from "./onboarding/profile.js";
import { isDesktop } from "./workspaces/desktop.js";

const SIDEBAR_KEY = "arc-sidebar-collapsed";

function readSidebarCollapsed() {
  try {
    const v = localStorage.getItem(SIDEBAR_KEY);
    if (v === "0" || v === "1") return v === "1";
  } catch {
    return false;
  }
  // Playbook: expanded at 1280 and above until the person chooses.
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return !window.matchMedia("(min-width: 1280px)").matches;
  }
  return false;
}

// A studio needs the width, so on a laptop its sidebar starts as icons. That choice is remembered on its own.
const STUDIO_SIDEBAR_KEY = "arc-sidebar-collapsed-studio";
const roomy = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(min-width: 1600px)") : null;

function readStudioSidebar() {
  try {
    const v = localStorage.getItem(STUDIO_SIDEBAR_KEY);
    return v === "0" || v === "1" ? v === "1" : null;
  } catch {
    return null;
  }
}

const inStudio = (s) => s.view === "studio" && s.studioTab !== "home" && s.studioTab !== "diagrams";

/** Is the sidebar down to icons on the page that is open now? */
export function sidebarShut(s) {
  if (!inStudio(s)) return s.sidebarCollapsed;
  return s.studioSidebarCollapsed ?? (s.sidebarCollapsed || !s.roomy);
}

function writeSidebarCollapsed(collapsed, key = SIDEBAR_KEY) {
  try {
    localStorage.setItem(key, collapsed ? "1" : "0");
  } catch {
    /* ignore */
  }
}

const VIEWS = ["home", "learn", "problems", "solve", "workspaces", "agents", "studio", "gallery", "library", "settings"];
const OLD_VIEWS = { runs: "problems", "control-studio": "studio" };

/** A page of Arc. A mistyped address opens Home, not a blank page. */
export function normalizeView(view) {
  const v = OLD_VIEWS[view] || view;
  if (v === "workspaces" && !isDesktop) return "home";
  return VIEWS.includes(v) ? v : "home";
}

/** Learn's sections. Plain Learn opens the student's own semester when Arc knows it; anything else opens the 44-lesson shelf. */
export function learnTabOf(view, tab) {
  if (view !== "learn") return "explore";
  if (["semesters", "revision", "explore", "formulas", "paper"].includes(tab)) return tab;
  return !tab && getProfile().semester ? "semesters" : "explore";
}

function bootRouteFromUrl() {
  if (typeof window === "undefined") return {};
  const q = new URLSearchParams(window.location.search);
  const problem = q.get("problem");
  if (problem) {
    return { view: "problems", currentRunId: problem, studioTab: "home", studioRunId: null, studioLab: null };
  }
  const view = q.get("view");
  if (!view) return {};
  const tab = q.get("tab");
  const session = q.get("session");
  const studioTab = view === "studio" ? tab || (session ? "control" : "home") : "home";
  return {
    view: normalizeView(view),
    learnSubjectId: view === "learn" ? q.get("subject") : null,
    learnTab: learnTabOf(view, tab),
    revisionFocus: view === "learn" ? q.get("focus") : null,
    studioTab,
    studioRunId: view === "studio" ? q.get("run") : null,
    studioLab: view === "studio" ? q.get("lab") : null,
  };
}

const _bootRoute = bootRouteFromUrl();

export const useLayout = create((set) => ({
  currentRunId: _bootRoute.currentRunId ?? null,
  view: _bootRoute.view ?? "home",
  learnSubjectId: _bootRoute.learnSubjectId ?? null,
  learnTab: _bootRoute.learnTab ?? "explore",
  revisionFocus: _bootRoute.revisionFocus ?? null,
  studioTab: _bootRoute.studioTab ?? "home",
  studioRunId: _bootRoute.studioRunId ?? null,
  studioLab: _bootRoute.studioLab ?? null,
  sidebarCollapsed: readSidebarCollapsed(),
  studioSidebarCollapsed: readStudioSidebar(),
  roomy: roomy ? roomy.matches : true,
  sidebarLastToggledAt: 0,
  agentEditing: false,
  themeMode: "light",
  commandOpen: false,
  openWorkspace: null, // {id, name, path_on_disk, path?, page?}
  studioPrefill: null, // {kind, values}: used once by the syllabus studio it names
  parametersOpen: false,
  parametersStale: false,
  problemTab: "work",
  graphDirty: false,
  selectedNodeId: null,
  capMessage: "",
  flowNodes: [],
  flowEdges: [],
  inspectorEpoch: 0,
  setRun: (id) =>
    set({
      currentRunId: id,
      view: "problems",
      graphDirty: false,
      selectedNodeId: null,
      capMessage: "",
      flowNodes: [],
      flowEdges: [],
      parametersOpen: false,
      parametersStale: false,
    }),
  clearRun: () =>
    set({
      currentRunId: null,
      graphDirty: false,
      selectedNodeId: null,
      capMessage: "",
      flowNodes: [],
      flowEdges: [],
      parametersOpen: false,
      parametersStale: false,
    }),
  setParametersStale: (parametersStale) => set({ parametersStale }),
  setView: (view) => set({ view: normalizeView(view) }),
  setLearnSubject: (learnSubjectId) => set({ learnSubjectId }),
  setLearnTab: (learnTab, revisionFocus = null) => set({ learnTab, revisionFocus }),
  setStudio: ({ tab, lab, runId } = {}) =>
    set((s) => ({
      studioTab: tab != null ? tab : s.studioTab,
      studioLab: lab !== undefined ? lab : s.studioLab,
      studioRunId: runId !== undefined ? runId : s.studioRunId,
    })),
  setStudioRunId: (studioRunId) => set({ studioRunId }),
  setAgentEditing: (agentEditing) => set({ agentEditing }),
  toggleSidebar: () =>
    set((s) => {
      const shut = !sidebarShut(s);
      const studio = inStudio(s);
      writeSidebarCollapsed(shut, studio ? STUDIO_SIDEBAR_KEY : SIDEBAR_KEY);
      return { [studio ? "studioSidebarCollapsed" : "sidebarCollapsed"]: shut, sidebarLastToggledAt: Date.now() };
    }),
  setSidebarCollapsed: (sidebarCollapsed) => {
    writeSidebarCollapsed(sidebarCollapsed);
    set({ sidebarCollapsed });
  },
  setThemeMode: (themeMode) => set({ themeMode }),
  setOpenWorkspace: (openWorkspace) => set({ openWorkspace }),
  setStudioPrefill: (studioPrefill) => set({ studioPrefill }),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setParametersOpen: (parametersOpen) => set({ parametersOpen }),
  setProblemTab: (problemTab) => set({ problemTab }),
  setGraphDirty: (graphDirty) => set({ graphDirty }),
  setSelectedNodeId: (selectedNodeId) => set({ selectedNodeId }),
  setCapMessage: (capMessage) => set({ capMessage }),
  setFlow: (flowNodes, flowEdges) => set({ flowNodes, flowEdges }),
  applyPartPatch: (id, patch) =>
    set((s) => ({
      flowNodes: s.flowNodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...patch } } : n,
      ),
      graphDirty: true,
      inspectorEpoch: s.inspectorEpoch + 1,
    })),
}));

roomy?.addEventListener?.("change", (e) => useLayout.setState({ roomy: e.matches }));
