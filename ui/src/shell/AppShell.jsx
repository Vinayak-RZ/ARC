import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { CommandPalette } from "./CommandPalette.jsx";
import { PageLoading } from "../components/PageLoading.jsx";
import { MobileNav } from "./MobileNav.jsx";
import { Sidebar } from "./Sidebar.jsx";
import { AppTopBar } from "./AppTopBar.jsx";
import { ServerStatus } from "./ServerStatus.jsx";
import { useRunsList } from "../hooks/useRun.js";
import { useRun } from "../hooks/useRun.js";
import { learnTabOf, sidebarShut, useLayout } from "../store.js";
import { applyTheme, getStoredTheme } from "./theme.js";
import { LearnPage, LearnSkeleton } from "../pages/LearnPage.jsx";
import { SubjectPage } from "../pages/SubjectPage.jsx";
import { warmLearnData } from "../hooks/useLearn.js";
const HomePage = lazy(() => import("../pages/HomePage.jsx").then((m) => ({ default: m.HomePage })));
const ProblemsPage = lazy(() => import("../pages/ProblemsPage.jsx").then((m) => ({ default: m.ProblemsPage })));
const ProblemDetailPage = lazy(() => import("../pages/ProblemDetailPage.jsx").then((m) => ({ default: m.ProblemDetailPage })));
const AgentsPage = lazy(() => import("../pages/AgentsPage.jsx").then((m) => ({ default: m.AgentsPage })));
const SettingsPage = lazy(() => import("../pages/SettingsPage.jsx").then((m) => ({ default: m.SettingsPage })));
const StudioPage = lazy(() => import("../pages/StudioPage.jsx").then((m) => ({ default: m.StudioPage })));
const SolvePage = lazy(() => import("../solve/SolvePage.jsx").then((m) => ({ default: m.SolvePage })));
const WorkspacesPage = lazy(() => import("../pages/WorkspacesPage.jsx").then((m) => ({ default: m.WorkspacesPage })));
import { AchievementsPanel } from "../components/AchievementsPanel.jsx";
import { UnlockToast } from "../components/UnlockToast.jsx";
import { renderSlot } from "../slots/registry.js";

function WorkspaceFallback({ view }) {
  return view === "learn" ? <LearnSkeleton /> : <PageLoading label="Loading page" />;
}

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
    if (useLayout.getState().view !== "studio" || document.querySelector(".studio-booting")) setVisit((n) => n + 1);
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

  const navigate = useCallback((opts) => applyRoute(opts, { push: true }), [applyRoute]);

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
    // ponytail: warm Learn before first click so SPA nav does not blank on lazy/network
    const warm = () => {
      warmLearnData();
      import("../pages/HomePage.jsx");
      import("../pages/ProblemsPage.jsx");
      import("../pages/StudioPage.jsx");
    };
    let idleId;
    let timeoutId;
    if (typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(warm);
    } else {
      timeoutId = setTimeout(warm, 200);
    }
    return () => {
      if (idleId != null && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
      if (timeoutId != null) clearTimeout(timeoutId);
    };
  }, [setLearnSubject, setLearnTab, setRun, setStudio, setStudioRunId, setThemeMode, setView]);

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

  // A new page starts at its top, not where the last one was scrolled to.
  useEffect(() => {
    document.getElementById("workspace")?.scrollTo(0, 0);
  }, [view]);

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
  const isBenchBleed = view === "studio" && !isStudioHomeBleed; // every studio has its own coloured stage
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
    <div className={shellClasses}>
      <a className="skip" href="#workspace">
        Skip to workspace
      </a>
      <Sidebar onNavigate={navigate} />
      <div className="product-main">
        <AppTopBar onNavigate={navigate} runMeta={runMeta} />
        <ServerStatus onBack={onServerBack} />
        <main id="workspace" className={isAnyBleed ? "workspace product-workspace is-bleed" : "workspace product-workspace"}>
          <Suspense key={visit} fallback={<WorkspaceFallback view={view} />}>{workspace}</Suspense>
        </main>
      </div>
      <MobileNav onNavigate={navigate} />
      <CommandPalette runs={runs} onNavigate={navigate} />
      <AchievementsPanel open={achievementsOpen} onClose={() => setAchievementsOpen(false)} />
      <UnlockToast />
    </div>
  );
}
