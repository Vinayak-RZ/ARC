import { create } from "zustand";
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

function writeSidebarCollapsed(collapsed) {
  try {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function normalizeView(view) {
  if (view === "runs") return "problems";
  if (view === "control-studio") return "studio";
  if (view === "workspaces" && !isDesktop) return "home";
  return view;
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
    learnTab: view === "learn" && tab === "revision" ? "revision" : "semesters",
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
  learnTab: _bootRoute.learnTab ?? "semesters",
  revisionFocus: _bootRoute.revisionFocus ?? null,
  studioTab: _bootRoute.studioTab ?? "home",
  studioRunId: _bootRoute.studioRunId ?? null,
  studioLab: _bootRoute.studioLab ?? null,
  sidebarCollapsed: readSidebarCollapsed(),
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
      const sidebarCollapsed = !s.sidebarCollapsed;
      writeSidebarCollapsed(sidebarCollapsed);
      return { sidebarCollapsed, sidebarLastToggledAt: Date.now() };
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
