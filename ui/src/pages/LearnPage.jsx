import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { BookMarked, Compass } from "lucide-react";
import { MascotState } from "../components/MascotState.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { packLabel } from "../lib/packLabels.js";
import { bcSubject } from "../bcSubject.js";
import { useCurriculum } from "../hooks/useLearn.js";
import { useLayout } from "../store.js";
import { getProfile } from "../onboarding/profile.js";
import { ExplorePage } from "../explore/ExplorePage.jsx";

const PracticePaper = lazy(() => import("../revision/PracticePaper.jsx").then((m) => ({ default: m.PracticePaper })));
const FormulaSheet = lazy(() => import("../revision/FormulaSheet.jsx").then((m) => ({ default: m.FormulaSheet })));
const RevisionMap = lazy(() => import("../revision/RevisionMap.jsx").then((m) => ({ default: m.RevisionMap })));

/** Four ways to show the same revision data, while the team decides which to keep. The first is the default. */
const REVISION_VIEWS = [
  { id: "roadmap", label: "Roadmap" },
  { id: "board", label: "Board" },
  { id: "map", label: "Map" },
  { id: "outline", label: "Outline" },
];
const REVISION_VIEW_KEY = "arc.revision.view";

function readRevisionView() {
  try {
    const v = localStorage.getItem(REVISION_VIEW_KEY);
    if (REVISION_VIEWS.some((x) => x.id === v)) return v;
  } catch {
    /* private mode: use the default */
  }
  return REVISION_VIEWS[0].id;
}

function useNarrow(px = 900) {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(`(max-width: ${px}px)`).matches);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${px}px)`);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [px]);
  return narrow;
}

function Bone({ className = "" }) {
  return <div className={`learn-bone ${className}`} />;
}

export function LearnSkeleton() {
  return (
    <div className="page-column learn-page" role="status" aria-busy="true" aria-label="Loading curriculum">
      <header className="page-header page-header-row learn-header">
        <div className="page-header-copy">
          <Bone className="learn-bone-title" />
          <Bone className="learn-bone-lede" />
        </div>
        <Bone className="learn-bone-mascot" />
      </header>
      <div className="learn-achievements-strip" aria-hidden="true">
        <Bone className="learn-bone-badge" />
        <Bone className="learn-bone-badge" />
        <Bone className="learn-bone-badge" />
        <Bone className="learn-bone-btn" />
      </div>
      <div className="learn-semester-rail" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <Bone key={i} className="learn-bone-chip" />
        ))}
      </div>
      <div className="learn-subject-grid" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="learn-subject-card">
            <Bone className="learn-bone-code" />
            <Bone className="learn-bone-name" />
            <Bone className="learn-bone-line" />
            <Bone className="learn-bone-bar" />
          </div>
        ))}
      </div>
    </div>
  );
}

function SubjectCard({ subj, onOpenSubject }) {
  const subjectKey = bcSubject(subj.pack || subj.title);
  const resources = (subj.notes || []).filter((n) => n.available).length;
  return (
    <button
      key={subj.id}
      type="button"
      className="learn-subject-card"
      data-subject={subjectKey}
      onClick={() => onOpenSubject(subj.id)}
    >
      <div className="bc-course-head">
        <span className="learn-code-label">
          {subj.code || "No course code"}
        </span>
        <strong className="learn-subject-title">{subj.title}</strong>
      </div>
      <div className="bc-course-body">
        {subj.pack ? <span className="tag" style={{ width: "fit-content" }}>{packLabel(subj.pack)}</span> : null}
        <span className={resources ? "learn-source provided" : "learn-source inferred"}>
          {resources ? (
            <>
              <BookMarked size={14} strokeWidth={1.5} aria-hidden /> {resources} study{" "}
              {resources === 1 ? "resource" : "resources"}
            </>
          ) : (
            <>
              <Compass size={14} strokeWidth={1.5} aria-hidden />{" "}
              {subj.source === "provided" ? "Syllabus only" : "Inferred syllabus"}
            </>
          )}
        </span>
        {subj.progress?.done > 0 ? (
          <div className="learn-progress">
            <div
              className="learn-progress-bar"
              role="progressbar"
              aria-valuenow={subj.progress.done}
              aria-valuemin={0}
              aria-valuemax={subj.progress.total}
            >
              <span style={{ width: `${Math.round((subj.progress.done / subj.progress.total) * 100)}%` }} />
            </div>
            <span>{subj.progress.done} of {subj.progress.total}</span>
          </div>
        ) : null}
      </div>
    </button>
  );
}

export function LearnPage({ onOpenSubject, onOpenAchievements, onNavigate }) {
  const { data, error, loading, reload } = useCurriculum();
  const tab = useLayout((s) => s.learnTab);
  const focus = useLayout((s) => s.revisionFocus);
  const narrow = useNarrow(900);
  const [viewPref, setViewPref] = useState(readRevisionView);
  const [picked, setPicked] = useState(false);
  const [mapStageSubject, setMapStageSubject] = useState("circuits");
  // Only the map can filter by course, so a "What this builds on" link opens there until another view is picked.
  const courseLink = !picked && Boolean(focus?.startsWith("subject:"));
  // The board and the map need a wide page; a phone offers the other two.
  const views = narrow ? REVISION_VIEWS.filter((v) => v.id === "roadmap" || v.id === "outline") : REVISION_VIEWS;
  const wanted = courseLink ? "map" : viewPref;
  const viewMode = views.some((v) => v.id === wanted) ? wanted : wanted === "board" ? "roadmap" : "outline";
  function pickView(id) {
    setPicked(true);
    setViewPref(id);
    try {
      localStorage.setItem(REVISION_VIEW_KEY, id);
    } catch {
      /* private mode: not remembered */
    }
  }
  const own = getProfile().semester;
  const current = own ?? data?.current_semester ?? 5;
  const [sem, setSem] = useState(own);
  useEffect(() => {
    if (data && sem == null) setSem(data.current_semester);
  }, [data, sem]);
  const semester = useMemo(
    () => (data?.semesters || []).find((s) => s.n === sem) || null,
    [data, sem],
  );

  // Only the semesters need the course list. Explore and the map load by themselves.
  if (loading && tab === "semesters") {
    return <LearnSkeleton />;
  }
  const failed = Boolean(error || !data);

  const hasMaterial = (subj) => (subj.notes || []).some((n) => n.available);
  const withMaterial = (semester?.subjects || []).filter(hasMaterial);
  const syllabusOnly = (semester?.subjects || []).filter((x) => !hasMaterial(x));

  const stageSubject = tab === "revision" ? (viewMode === "map" ? mapStageSubject : "maths") : tab === "explore" ? "signals" : "circuits";

  if (tab === "explore" && !focus) {
    return <ExplorePage lessonId={null} onNavigate={onNavigate} />;
  }

  return (
    <div className="page-column learn-page bc-learn-full">
      <div className={`bc-page-stage${tab === "revision" ? " bc-page-stage-tight" : ""}`} data-subject={stageSubject}>
        <div className="bc-page-stage-in">
          <div className="bc-stage-pills">
            <div className="rv-segmented" role="tablist" aria-label="Learn sections">
              <button type="button" role="tab" aria-selected={tab === "explore"} onClick={() => onNavigate?.({ view: "learn", tab: "explore" })}>
                Lessons
              </button>
              <button type="button" role="tab" aria-selected={tab === "semesters"} onClick={() => onNavigate?.({ view: "learn", tab: "semesters" })}>
                Semesters
              </button>
              <button type="button" role="tab" aria-selected={tab === "revision"} onClick={() => onNavigate?.({ view: "learn", tab: "revision" })}>
                Revision map
              </button>
              <button type="button" role="tab" className="bc-mobile-only-tab" aria-selected={false} onClick={() => onNavigate?.({ view: "library" })}>
                Library
              </button>
            </div>
            {tab === "revision" ? (
              <div className="rv-segmented" role="group" aria-label="View">
                {views.map((v) => (
                  <button key={v.id} type="button" aria-pressed={viewMode === v.id} onClick={() => pickView(v.id)}>
                    {v.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {tab === "revision" ? (
            <h1 className="visually-hidden">Learn</h1>
          ) : tab === "explore" ? (
            <>
              <h1 className="bc-page-stage-title">{focus ? "Explore" : "Drag to learn."}</h1>
              {!focus ? (
                <p className="bc-page-stage-lede">Short lessons you learn by dragging things. Each one asks a few questions and takes a few minutes.</p>
              ) : null}
            </>
          ) : (
            <>
              <h1 className="bc-page-stage-title">Learn</h1>
              {!failed ? (
                <div
                  className="bc-sem-rail"
                  role="tablist"
                  aria-label="Semesters"
                  onKeyDown={(e) => {
                    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                    e.preventDefault();
                    const next = e.key === "ArrowRight" ? Math.min(8, sem + 1) : Math.max(1, sem - 1);
                    setSem(next);
                  }}
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="tab"
                      aria-selected={sem === n}
                      tabIndex={sem === n ? 0 : -1}
                      className={sem === n ? "chip is-pressed" : "chip"}
                      onClick={() => setSem(n)}
                    >
                      Sem {n}
                      {n === current ? <span className="learn-now">Now</span> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {tab === "explore" ? (
        <div className="bc-page-body">
          <ExplorePage lessonId={focus} onNavigate={onNavigate} />
        </div>
      ) : tab === "formulas" ? (
        <div className="bc-page-body">
          <Suspense fallback={<div className="rv-loading" aria-busy="true" />}>
            <FormulaSheet subjectId={focus} onNavigate={onNavigate} />
          </Suspense>
        </div>
      ) : tab === "paper" ? (
        <div className="bc-page-body">
          <Suspense fallback={<div className="rv-loading" aria-busy="true" />}>
            <PracticePaper focus={focus} onNavigate={onNavigate} />
          </Suspense>
        </div>
      ) : tab === "revision" ? (
        <Suspense fallback={<div className="rv-loading" aria-busy="true" />}>
          <RevisionMap onNavigate={onNavigate} focus={focus} viewMode={viewMode} onStageSubject={setMapStageSubject} />
        </Suspense>
      ) : (
        <div className="bc-page-body">
          {failed ? (
            <MascotState kind="error" title="Your courses did not load" actionLabel="Try again" onAction={reload} />
          ) : !semester?.subjects?.length ? (
            <p className="hint">No subjects listed for this semester.</p>
          ) : (
            <>
              {withMaterial.length ? (
                <div className="learn-subject-grid">
                  {withMaterial.map((subj) => (
                    <SubjectCard key={subj.id} subj={subj} onOpenSubject={onOpenSubject} />
                  ))}
                </div>
              ) : null}
              {syllabusOnly.length ? (
                <section className="learn-muted-group" aria-label="Syllabus only">
                  <h2 className="learn-group-label">Syllabus only</h2>
                  <div className="learn-subject-grid">
                    {syllabusOnly.map((subj) => (
                      <SubjectCard key={subj.id} subj={subj} onOpenSubject={onOpenSubject} />
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          )}
          <p className="learn-footer">
            <button type="button" className="rv-link" onClick={onOpenAchievements}>
              Achievements
            </button>
          </p>
        </div>
      )}
    </div>
  );
}
