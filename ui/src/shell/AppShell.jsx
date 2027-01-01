import { Suspense, useCallback, useEffect, useState } from "react";
import { PageLoading } from "../components/PageLoading.jsx";
import { MobileNav } from "./MobileNav.jsx";
import { Sidebar } from "./Sidebar.jsx";
import { AppTopBar } from "./AppTopBar.jsx";
import { ServerStatus } from "./ServerStatus.jsx";
import { useRunsList } from "../hooks/useRun.js";
import { useRun } from "../hooks/useRun.js";
import { learnTabOf, sidebarShut, useLayout } from "../store.js";
import { applyTheme, getStoredTheme } from "./theme.js";
import { lazyPage, warmWhenIdle } from "./warm.js";
import { warmLearnData } from "../hooks/useLearn.js";
// When its file does not arrive the search box shuts again, so the next Ctrl+K asks for it again.
const CommandPalette = lazyPage(() => import("./CommandPalette.jsx"), "CommandPalette", () => useLayout.getState().setCommandOpen(false));
const LearnPage = lazyPage(() => import("../pages/LearnPage.jsx"), "LearnPage");
const SubjectPage = lazyPage(() => import("../pages/SubjectPage.jsx"), "SubjectPage");
const HomePage = lazyPage(() => import("../pages/HomePage.jsx"), "HomePage");
const ProblemsPage = lazyPage(() => import("../pages/ProblemsPage.jsx"), "ProblemsPage");
const ProblemDetailPage = lazyPage(() => import("../pages/ProblemDetailPage.jsx"), "ProblemDetailPage");
const AgentsPage = lazyPage(() => import("../pages/AgentsPage.jsx"), "AgentsPage");
const SettingsPage = lazyPage(() => import("../pages/SettingsPage.jsx"), "SettingsPage");
const StudioPage = lazyPage(() => import("../pages/StudioPage.jsx"), "StudioPage");
const SolvePage = lazyPage(() => import("../solve/SolvePage.jsx"), "SolvePage");
const WorkspacesPage = lazyPage(() => import("../pages/WorkspacesPage.jsx"), "WorkspacesPage");
import { AchievementsPanel } from "../components/AchievementsPanel.jsx";
import { UnlockToast } from "../components/UnlockToast.jsx";
import { renderSlot } from "../slots/registry.js";

/** The pages of the menu by view. The Library is drawn through its slot, so here it is only fetched ahead. */
const PAGES = {
  home: HomePage,
  learn: LearnPage,
  problems: ProblemsPage,
  studio: StudioPage,
  library: lazyPage(() => import("../slots/library.jsx"), "Library"),
  agents: AgentsPage,
  settings: SettingsPage,
};
// A menu entry fetches its page when it is pointed at or reached with the keyboard.
const warmPointedAt = (e) => {
  const name = e.target.closest(".sidebar-nav-item, .mobile-bottom-nav-item")?.textContent.toLowerCase();
  PAGES[name === "studios" ? "studio" : name]?.warm();
};
// The page in the address is wanted for sure, so it is asked for before the first draw, not after it.
const opened = useLayout.getState();
(opened.currentRunId ? ProblemDetailPage : opened.learnSubjectId ? SubjectPage : PAGES[opened.view])?.warm();

function readUrlState() {
  const q = new URLSearchParams(window.location.search);
  const view = q.get("view");
  const runParam = q.get("run");
  const problem = q.get("problem") || (view === "studio" ? null : runParam);
  const subject = q.get("subject");
  const tab = q.get("tab");
  const lab = q.get("lab");
  const focus = q.get("focus");
  const studioRun = view === "studio" ? runParam : null;
  return { view, problem, subject, tab, lab, focus, studioRun };
}

export function AppShell() {
  const view = useLayout((s) => s.view);
  const sidebarCollapsed = useLayout(sidebarShut);
  const id = useLayout((s) => s.currentRunId);
  const learnSubjectId = useLayout((s) => s.learnSubjectId);
  const setLearnTab = useLayout((s) => s.setLearnTab);
  const setView = useLayout((s) => s.setView);
  const setRun = useLayout((s) => s.setRun);
  const clearRun = useLayout((s) => s.clearRun);
  const setLearnSubject = useLayout((s) => s.setLearnSubject);
  const setStudio = useLayout((s) => s.setStudio);
  const setStudioRunId = useLayout((s) => s.setStudioRunId);
  const setThemeMode = useLayout((s) => s.setThemeMode);
  const { runs, loading: runsLoading, error: runsError, reload, seeding } = useRunsList();
  const { data } = useRun(id);
  const [achievementsOpen, setAchievementsOpen] = useState(false);
  const [visit, setVisit] = useState(0);
  const onServerBack = useCallback(() => {
    reload();
    // Load the page afresh, except an open studio, which may hold a drawing that is not saved.
    if (useLayout.getState().view !== "studio" || document.querySelector(".studio-booting, .page-not-loaded")) setVisit((n) => n + 1);
  }, [reload]);
  const [settingsTab, setSettingsTab] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    const raw = q.get("view") === "settings" ? q.get("tab") || "appearance" : "appearance";
    return raw === "agents" ? "appearance" : raw;
  });

  const applyRoute = useCallback(
    ({ view: nextView, runId, subject, tab, lab, focus, run }, { push = true } = {}) => {
      const url = new URL(window.location.href);
      if (runId) {
        setRun(runId);
        setLearnSubject(null);
        url.searchParams.set("problem", runId);
        url.searchParams.delete("view");
        url.searchParams.delete("run");
        url.searchParams.delete("subject");
        url.searchParams.delete("tab");
        url.searchParams.delete("lab");
      } else {
        const v = nextView === "settings" && tab === "agents" ? "agents" : nextView || "home";
        setView(v);
        clearRun();
        url.searchParams.set("view", v);
        url.searchParams.delete("problem");
        url.searchParams.delete("run");
        if (v === "learn") {
          if (subject) {
            setLearnSubject(subject);
            url.searchParams.set("subject", subject);
          } else {
            setLearnSubject(null);
            url.searchParams.delete("subject");
          }
        } else {
          setLearnSubject(null);
          url.searchParams.delete("subject");
        }
        if (v === "studio") {
          const nextTab = tab || "home";
          // A session, view or example in the address belongs to the studio being left.
          if (nextTab !== url.searchParams.get("tab")) {
            for (const key of ["session", "sv", "mode", "golden"]) url.searchParams.delete(key);
          }
          const nextLab = lab || null;
          const linkedRun = run || null;
          if (linkedRun) url.searchParams.set("run", linkedRun);
          setStudio({ tab: nextTab, lab: nextLab, runId: linkedRun });
          setStudioRunId(linkedRun);
          if (nextTab === "home") {
            url.searchParams.delete("tab");
          } else {
            url.searchParams.set("tab", nextTab);
          }
          if (nextLab) url.searchParams.set("lab", nextLab);
          else url.searchParams.delete("lab");
        } else if (v === "settings") {
          url.searchParams.delete("session");
          url.searchParams.delete("lab");
          const next = tab && tab !== "agents" ? tab : "appearance";
          setSettingsTab(next);
          url.searchParams.set("tab", next);
        } else {
          url.searchParams.delete("session");
          url.searchParams.delete("tab");
          url.searchParams.delete("lab");
        }
        if (v === "learn" && !subject) {
          const resolvedTab = learnTabOf(v, tab);
          setLearnTab(resolvedTab, focus || null);
          if (tab) url.searchParams.set("tab", resolvedTab);
          else url.searchParams.delete("tab");
          if (focus) url.searchParams.set("focus", focus);
          else url.searchParams.delete("focus");
        } else {
          const kind = v === "solve" ? focus || null : null; // the kind of problem being solved
          setLearnTab("explore", kind);
          if (kind) url.searchParams.set("focus", kind);
          else url.searchParams.delete("focus");
        }
      }
      if (push) window.history.pushState({}, "", url);
      else window.history.replaceState({}, "", url);
    },
    [clearRun, setLearnSubject, setLearnTab, setRun, setStudio, setStudioRunId, setView],
  );

  const navigate = useCallback((opts) => {
    applyRoute(opts, { push: true });
    if (document.querySelector(".page-not-loaded")) setVisit((n) => n + 1); // the same menu entry again is another try
  }, [applyRoute]);

  useEffect(() => {
    const mode = getStoredTheme();
    setThemeMode(mode);
    applyTheme(mode);
    const { view: v, problem, subject, tab, lab, focus, studioRun } = readUrlState();
    if (problem) setRun(problem);
    else if (v) {
      setView(v);
      if (v === "learn" && subject) setLearnSubject(subject);
      if (v === "learn" && !subject) setLearnTab(learnTabOf(v, tab), focus || null);
      if (v === "solve") setLearnTab("semesters", focus || null);
      if (v === "studio") {
        const session = new URLSearchParams(window.location.search).get("session");
        setStudio({ tab: tab || (session ? "control" : "home"), lab: lab || null, runId: studioRun });
        setStudioRunId(studioRun);
      }
      if (v === "settings" && tab === "agents") setView("agents");
      else if (v === "settings") setSettingsTab(tab || "appearance");
    }
    // So that the first click on the menu shows the page at once.
    return warmWhenIdle([
      ...[HomePage, LearnPage, ProblemsPage, StudioPage, CommandPalette, SubjectPage].map((page) => page.warm),
      warmLearnData,
    ]);
  }, [setLearnSubject, setLearnTab, setRun, setStudio, setStudioRunId, setThemeMode, setView]);

  // The search box has a file of its own. While it is shut its keys are handled here; while it is open it handles them.
  const searching = useLayout((s) => s.commandOpen);
  useEffect(() => {
    if (searching) return undefined;
    const onKey = (e) => {
      const key = e.metaKey || e.ctrlKey ? e.key.toLowerCase() : "";
      if (key !== "k" && key !== "b") return;
      e.preventDefault();
      const { toggleSidebar, setCommandOpen, sidebarLastToggledAt } = useLayout.getState();
      if (key === "b") toggleSidebar();
      else setTimeout(() => setCommandOpen(true), Math.max(0, sidebarLastToggledAt + 180 - Date.now())); // after the sidebar has stopped moving
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searching]);

  useEffect(() => {
    const preference = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!preference) return undefined;
    const followSystem = () => {
      if (useLayout.getState().themeMode === "system") applyTheme("system");
    };
    preference.addEventListener?.("change", followSystem);
    if (!preference.addEventListener) preference.addListener?.(followSystem);
    return () => {
      preference.removeEventListener?.("change", followSystem);
      if (!preference.removeEventListener) preference.removeListener?.(followSystem);
    };
  }, []);

  useEffect(() => {
    function onPop() {
      const { view: v, problem, subject, tab, lab, focus, studioRun } = readUrlState();
      if (problem) {
        setRun(problem);
      } else {
        clearRun();
        setView(v || "home");
        setLearnSubject(v === "learn" ? subject || null : null);
        setLearnTab(learnTabOf(v, tab), v === "learn" || v === "solve" ? focus || null : null);
        if (v === "studio") {
          const session = new URLSearchParams(window.location.search).get("session");
          setStudio({ tab: tab || (session ? "control" : "home"), lab: lab || null, runId: studioRun });
          setStudioRunId(studioRun);
        } else {
          setStudioRunId(null);
        }
        if ((v || "home") === "settings" && tab === "agents") setView("agents");
        else if ((v || "home") === "settings") setSettingsTab(tab || "appearance");
      }
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [clearRun, setLearnSubject, setLearnTab, setRun, setStudio, setStudioRunId, setView]);

  const openProblem = (runId) => navigate({ view: "problems", runId });
  const runMeta = id ? runs.find((r) => r.id === id) || { id, title: data?.title, modified_at: data?.modified_at } : null;
  let workspace = null;
  if (view === "home") {
    workspace = (
      <HomePage
        runs={runs}
        onRunsChange={reload}
        onOpenProblem={openProblem}
        onNavigate={navigate}
        seeding={seeding}
      />
    );
  } else if (view === "learn" && !learnSubjectId) {
    workspace = (
      <LearnPage
        onOpenSubject={(sid) => navigate({ view: "learn", subject: sid })}
        onOpenAchievements={() => setAchievementsOpen(true)}
        onNavigate={navigate}
      />
    );
  } else if (view === "learn" && learnSubjectId) {
    workspace = (
      <SubjectPage
        subjectId={learnSubjectId}
        onBack={() => navigate({ view: "learn" })}
        onNavigate={navigate}
      />
    );
  } else if (view === "problems" && !id) {
    workspace = (
      <ProblemsPage
        runs={runs}
        loading={runsLoading}
        error={runsError}
        onReload={reload}
        onOpenProblem={openProblem}
        onTryExample={() => navigate({ view: "home" })}
        onNewProblem={() => navigate({ view: "solve" })}
        onNavigate={navigate}
        seeding={seeding}
      />
    );
  } else if (view === "problems" && id) {
    workspace = <ProblemDetailPage id={id} data={data} runMeta={runMeta} onNavigate={navigate} onRunsChange={reload} />;
  } else if (view === "solve") workspace = <SolvePage onNavigate={navigate} onSaved={reload} />;
  else if (view === "workspaces") workspace = <WorkspacesPage onNavigate={navigate} />;
  else if (view === "studio") workspace = <StudioPage onNavigate={navigate} />;
  else if (view === "gallery") workspace = renderSlot("visual.gallery");
  else if (view === "library") workspace = renderSlot("rag.inventory");
  else if (view === "agents") workspace = <AgentsPage runs={runs} onOpenProblem={openProblem} onNavigate={navigate} />;
  else if (view === "settings") workspace = <SettingsPage onRunsChange={reload} onNavigate={navigate} initialTab={settingsTab} />;
  const learnTab = useLayout((s) => s.learnTab);
  const studioTabNow = useLayout((s) => s.studioTab) || "home";
  const revFocusNow = useLayout((s) => s.revisionFocus);
  const isHomeBleed = view === "home";
  const isLearnBleed = view === "learn" && !learnSubjectId;
  const isSubjectBleed = view === "learn" && Boolean(learnSubjectId);
  const isSolveListBleed = view === "solve" && !revFocusNow;
  const isSolvePracticeList = (view === "solve" && revFocusNow === "practice") || (view === "problems" && !id);
  const isStudioHomeBleed = view === "studio" && (studioTabNow === "home" || studioTabNow === "diagrams");
  const isBenchBleed = view === "studio" && ["dcdc", "rectifier", "inverter", "power", "machine", "bridge", "meter", "smith", "circuit"].includes(studioTabNow) && ["power", "machine", "bridge", "meter", "smith", "circuit"].includes(studioTabNow);
  const isWorkspacesBleed = view === "workspaces";
  const isAgentsBleed = view === "agents";
  const isSettingsBleed = view === "settings";
  const isLibraryBleed = view === "library";
  const isAnyBleed = isHomeBleed || isLearnBleed || isSubjectBleed || isSolveListBleed || isSolvePracticeList || isStudioHomeBleed || isBenchBleed || isWorkspacesBleed || isAgentsBleed || isSettingsBleed || isLibraryBleed;
  const stageClass = isHomeBleed
    ? "is-bc-home"
    : isLearnBleed && learnTab === "revision"
      ? "is-bc-roadmap"
      : isLearnBleed && learnTab === "explore"
        ? "is-bc-explore"
        : isLearnBleed
          ? "is-bc-learn"
          : isSolveListBleed
            ? "is-bc-solve"
            : isSolvePracticeList
              ? "is-bc-practise"
              : isStudioHomeBleed
                ? "is-bc-studios"
                : isWorkspacesBleed
                  ? "is-bc-workspaces"
                  : isAgentsBleed
                    ? "is-bc-agents"
                    : isSettingsBleed
                      ? "is-bc-settings"
                      : isLibraryBleed
                        ? "is-bc-library"
                      : isSubjectBleed || isBenchBleed
                    ? "is-bc-dynamic"
                    : "";
  const shellClasses = [
    "product-shell",
    sidebarCollapsed ? "is-sidebar-collapsed" : "",
    isAnyBleed ? "is-bc-bleed" : "",
    stageClass,
  ].filter(Boolean).join(" ");
  return (
    <div className={shellClasses} onPointerOver={warmPointedAt} onFocus={warmPointedAt}>
      <a className="skip" href="#workspace">
        Skip to workspace
      </a>
      <Sidebar onNavigate={navigate} />
      <div className="product-main">
        <AppTopBar onNavigate={navigate} runMeta={runMeta} />
        <ServerStatus onBack={onServerBack} />
        <main id="workspace" className={isAnyBleed ? "workspace product-workspace is-bleed" : "workspace product-workspace"}>
          <Suspense key={visit} fallback={<PageLoading label="Loading page" />}>{workspace}</Suspense>
        </main>
      </div>
      <MobileNav onNavigate={navigate} />
      <Suspense fallback={null}>{searching ? <CommandPalette runs={runs} onNavigate={navigate} /> : null}</Suspense>
      <AchievementsPanel open={achievementsOpen} onClose={() => setAchievementsOpen(false)} />
      <UnlockToast />
    </div>
  );
}
