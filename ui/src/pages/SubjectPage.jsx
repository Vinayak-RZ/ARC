import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useResizable } from "../shell/useResizable.js";
import { Splitter } from "../shell/Splitter.jsx";
import { useCurriculum, useAchievements, postProgress, tryRecipe } from "../hooks/useLearn.js";
import { MascotState } from "../components/MascotState.jsx";
import { LessonLink } from "../explore/ExplorePage.jsx";
import { lessonsForCourse } from "../explore/registry.js";
import { enough, kindsFor, newNumber } from "../revision/paper.js";
import { useForms } from "../solve/useForms.js";
import { useRevisionGraph } from "../revision/useRevision.js";
import { bcSubject, useStageTopBar } from "../bcSubject.js";

const CONTENT_TABS = [
  { id: "notes", label: "Notes" },
  { id: "topics", label: "Topics" },
  { id: "practice", label: "Practice" },
  { id: "labs", label: "Labs" },
];

/** SDSLabs' StudyPortal (IIT Roorkee) files material under the same course codes. Arc links there and copies nothing. */
function studyPortalUrl(code) {
  return /^[A-Z]{3}-\d{3}$/.test(code || "") ? `https://studyportal.sdslabs.co/files/${code}` : null;
}

function syncEmbeddedTheme(event) {
  event.currentTarget.contentWindow?.postMessage(
    { type: "arc-theme", theme: document.documentElement.dataset.theme || "light" },
    "*",
  );
}

/** The course's topics from the revision map, in study order, each opening its formulas there. */
function CourseTopics({ topics, heading, onNavigate }) {
  if (!topics.length) return null;
  return (
    <section aria-label="Topics to revise">
      {heading ? <h2 className="learn-group-label">Topics to revise</h2> : null}
      <ul className="rv-rows learn-topic-rows">
        {topics.map((t) => (
          <li key={t.id}>
            <button type="button" className="rv-row" onClick={() => onNavigate?.({ view: "learn", tab: "revision", focus: t.id })}>
              <span className="rv-row-main">
                <span className="rv-row-title">{t.title}</span>
                <span className="rv-row-meta">{t.idea}</span>
              </span>
              <ArrowRight size={14} aria-hidden className="rv-row-go" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SubjectPage({ subjectId, onBack, onNavigate }) {
  const { data, error, loading, reload } = useCurriculum();
  const { reload: reloadAchievements } = useAchievements();
  const [topicId, setTopicId] = useState(null);
  const [tab, setTab] = useState("notes");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [labModal, setLabModal] = useState(null);
  const [resourceModal, setResourceModal] = useState(null);
  const [selectedNotesUrl, setSelectedNotesUrl] = useState("");

  const subject = useMemo(() => {
    if (!data) return null;
    for (const sem of data.semesters || []) {
      const hit = (sem.subjects || []).find((s) => s.id === subjectId);
      if (hit) return { ...hit, semester: sem.n };
    }
    return null;
  }, [data, subjectId]);

  const layoutRef = useRef(null);
  const navSplit = useResizable({
    key: "learn.nav", cssVar: "--learn-nav-w", axis: "x", defaultPx: 280, minPx: 200, maxPx: 520,
    side: "start", containerRef: layoutRef, minOtherPx: 420, enabled: Boolean(subject?.topics?.length),
  });

  useEffect(() => {
    if (subject?.topics?.length && !topicId) setTopicId(subject.topics[0].id);
  }, [subject, topicId]);

  useEffect(() => {
    if (!subject) return;
    const notes = (subject.notes || []).filter((n) => n.kind === "notes" && n.available);
    if (!notes.length && tab === "notes") setTab("practice");
  }, [subject, tab]);

  const topic = (subject?.topics || []).find((t) => t.id === topicId) || null;
  const notesFiles = (subject?.notes || []).filter((n) => n.kind === "notes" && n.available);
  const notesFile = notesFiles.find((n) => n.url === selectedNotesUrl) || notesFiles[0];
  const practiceFiles = (subject?.notes || []).filter((n) => n.kind === "practice" && n.available);
  const originalLabs = (subject?.notes || []).filter((n) => n.kind === "lab" && n.available);
  const { data: map } = useRevisionGraph();
  const { forms } = useForms();
  const mapTopics = (map?.concepts || []).filter((c) => c.subject === subjectId);
  // With nothing of its own to show, a course page is just its lessons and topics.
  const hasMaterial = Boolean(subject?.topics?.length || notesFiles.length || practiceFiles.length || originalLabs.length);
  const iframeSrc = notesFile
    ? notesFile.url + (topic?.anchor ? `#${topic.anchor}` : "")
    : null;

  useEffect(() => {
    if (!notesFiles.some((n) => n.url === selectedNotesUrl)) {
      setSelectedNotesUrl(notesFiles[0]?.url || "");
    }
  }, [subjectId, notesFiles, selectedNotesUrl]);

  async function toggleDone(t, done) {
    const key = `${subject.id}/${t.id}`;
    try {
      await postProgress({ topic: key, done });
      await reload();
      await reloadAchievements();
    } catch {
      setToast("Could not save progress");
      setTimeout(() => setToast(""), 3000);
    }
  }

  async function onTry(recipeId) {
    setBusy(true);
    try {
      const r = await tryRecipe(recipeId);
      await reloadAchievements();
      onNavigate({ view: "problems", runId: r.run_id });
    } catch {
      setToast("Sample run failed (recipe may not be ready yet)");
      setTimeout(() => setToast(""), 3000);
    } finally {
      setBusy(false);
    }
  }

  async function openLab(labId) {
    try {
      await postProgress({ lab: labId });
      await reloadAchievements();
    } catch {
      /* ignore */
    }
    onNavigate({ view: "studio", tab: "labs", lab: labId });
  }

  const _stageKey = bcSubject(subject?.pack || subject?.title);
  useEffect(useStageTopBar(_stageKey), [_stageKey]);

  if (loading) {
    return (
      <div className="learn-subject-page" role="status" aria-busy="true" aria-label="Loading subject">
        <header className="learn-subject-header">
          <div className="learn-bone learn-bone-code" />
          <div className="learn-bone learn-bone-title" />
          <div className="learn-bone learn-bone-lede" />
        </header>
        <div className="learn-subject-layout">
          <aside className="learn-outline" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="learn-bone learn-bone-line" />
            ))}
          </aside>
          <div className="learn-bone learn-bone-notes" aria-hidden="true" />
        </div>
      </div>
    );
  }
  if (error || !subject) {
    return (
      <div className="learn-page">
        <button type="button" className="text-link" onClick={onBack}>
          ← Learn
        </button>
        {error ? (
          <MascotState kind="error" title="This course did not load" actionLabel="Try again" onAction={reload} />
        ) : (
          <MascotState kind="error" title="There is no such course" actionLabel="Back" onAction={onBack} />
        )}
      </div>
    );
  }

  const labIds = topic?.labs?.length
    ? topic.labs
    : [...new Set((subject.topics || []).flatMap((t) => t.labs || []))];

  return (
    <div className="page-column learn-subject-page">
      <header className="page-header learn-subject-header bc-stage-band" data-subject={bcSubject(subject.pack || subject.title)} style={{ display: "block", marginBottom: 16 }}>
        <p className="page-eyebrow">
          Semester {subject.semester}
          {subject.code ? ` · ${subject.code}` : ""}
        </p>
        <h1>{subject.title}</h1>
        <p className="learn-subject-links">
          <button type="button" className="bc-btn is-white" style={{ minHeight: 36, paddingInline: 14, fontSize: 13 }} onClick={() => onNavigate?.({ view: "learn", tab: "revision", focus: `subject:${subject.id}` })}>
            What this builds on
          </button>
          {mapTopics.some((t) => t.formulas?.length) ? (
            <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "learn", tab: "formulas", focus: subject.id })}>
              Formula sheet
            </button>
          ) : null}
          {forms && enough(kindsFor(forms, mapTopics, subject.id)) ? (
            <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "learn", tab: "paper", focus: `${subject.id}:${newNumber()}` })}>
              Practice paper
            </button>
          ) : null}
          {studyPortalUrl(subject.code) ? (
            <a className="rv-link" href={studyPortalUrl(subject.code)} target="_blank" rel="noreferrer">
              Past papers and notes on StudyPortal
            </a>
          ) : null}
        </p>
        {hasMaterial ? (
          <p className="home-lede">
            {(subject.notes || []).some((n) => n.available)
              ? "Study material available"
              : subject.source === "provided"
                ? "Syllabus only"
                : "Inferred syllabus"}
            {" · "}
            {subject.progress?.total
              ? `${subject.progress?.done || 0} / ${subject.progress.total} topics`
              : "Not started"}
          </p>
        ) : null}
      </header>

      {lessonsForCourse(subject.code).length ? (
        <section aria-label="Interactive lessons">
          <h2 className="learn-group-label">Learn by dragging</h2>
          <div className="cx-course-lessons">
            {lessonsForCourse(subject.code).map((l) => <LessonLink key={l.id} lesson={l} onNavigate={onNavigate} />)}
          </div>
        </section>
      ) : null}

      {hasMaterial ? null : <CourseTopics topics={mapTopics} heading onNavigate={onNavigate} />}

      {hasMaterial ? (
      <div ref={layoutRef} className={subject.topics?.length ? "learn-subject-layout" : "learn-subject-layout is-single"}>
        {subject.topics?.length ? (
          <aside className="learn-outline" aria-label="Topics">
            <ol>
              {(subject.topics || []).map((t) => (
                <li key={t.id} className={t.id === topicId ? "is-active" : undefined}>
                  <div className="learn-topic-row">
                    <label className="learn-topic-check">
                      <input
                        type="checkbox"
                        checked={!!t.done}
                        onChange={(e) => toggleDone(t, e.target.checked)}
                      />
                      <span className="visually-hidden">Done</span>
                    </label>
                    <button type="button" className="learn-outline-topic" onClick={() => setTopicId(t.id)}>
                      {t.title}
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </aside>
        ) : null}

        <div className="learn-subject-main">
          <div className="tabs" role="tablist">
            {CONTENT_TABS.map((t) => {
              if (t.id === "notes" && !notesFile) return null;
              if (t.id === "topics" && !mapTopics.length) return null;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  className={tab === t.id ? "tab is-active" : "tab"}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {tab === "notes" ? (
            notesFile ? (
              <>
                {notesFiles.length > 1 ? (
                  <label className="learn-resource-picker">
                    <span>Study material</span>
                    <select
                      value={notesFile.url}
                      onChange={(event) => setSelectedNotesUrl(event.target.value)}
                    >
                      {notesFiles.map((file) => (
                        <option key={file.url} value={file.url}>{file.label}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <iframe
                  className="learn-notes-frame"
                  title={`${subject.code || subject.title}: ${notesFile.label}`}
                  sandbox="allow-scripts"
                  src={iframeSrc}
                  onLoad={syncEmbeddedTheme}
                />
              </>
            ) : (
              <MascotState
                kind="empty"
                title="Notes for this subject are not added. Topics come from the inferred syllabus."
              />
            )
          ) : null}

          {tab === "topics" ? <CourseTopics topics={mapTopics} onNavigate={onNavigate} /> : null}

          {tab === "practice" ? (
            <div className="learn-practice">
              {practiceFiles.length ? (
                <section className="learn-resource-list" aria-label="Course practice materials">
                  <h2>Course materials</h2>
                  {practiceFiles.map((file) => (
                    <button
                      key={file.url}
                      type="button"
                      className="button-secondary"
                      onClick={() => setResourceModal(file)}
                    >
                      {file.label}
                    </button>
                  ))}
                </section>
              ) : null}
              {!topic?.recipes?.length ? (
                practiceFiles.length ? null : <p className="hint">No Arc recipe for this topic yet.</p>
              ) : (
                <ul className="learn-recipe-list">
                  {topic.recipes.map((r) => (
                    <li key={r.id}>
                      <div>
                        <strong>{r.title}</strong>
                        {subject.pack ? <span className="tag copper">{subject.pack}</span> : null}
                      </div>
                      <div className="learn-recipe-actions">
                        <button
                          type="button"
                          className="button-primary"
                          disabled={busy}
                          onClick={() => onTry(r.id)}
                        >
                          Try sample
                        </button>
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => onNavigate({ view: "home" })}
                        >
                          Ask your own
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          {tab === "labs" ? (
            <div className="learn-labs">
              {!labIds.length && !originalLabs.length ? (
                <p className="hint">No labs linked for this subject.</p>
              ) : null}
              <div className="learn-lab-grid">
                {labIds.map((lab) => (
                  <button key={lab} type="button" className="learn-lab-card" onClick={() => openLab(lab)}>
                    <strong>{lab}</strong>
                    <span className="hint">Open in Studio</span>
                  </button>
                ))}
              </div>
              {originalLabs.map((lab) => (
                <button
                  key={lab.url}
                  type="button"
                  className="button-secondary"
                  onClick={() => setLabModal(lab)}
                >
                  Open original lab
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <Splitter
          resizable={navSplit}
          label="Resize topics column"
          media="(min-width: 901px)"
          frameStyle={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "var(--learn-nav-w, 280px)" }}
        />
      </div>

      ) : null}

      {toast ? (
        <div className="learn-toast" role="status">
          {toast}
        </div>
      ) : null}

      {labModal ? (
        <div className="learn-modal" role="dialog" aria-modal="true">
          <div className="learn-modal-panel">
            <header>
              <strong>{labModal.label}</strong>
              <button type="button" className="button-secondary" onClick={() => setLabModal(null)}>
                Close
              </button>
            </header>
            <iframe title={labModal.label} sandbox="allow-scripts" src={labModal.url} className="learn-notes-frame" onLoad={syncEmbeddedTheme} />
          </div>
        </div>
      ) : null}
      {resourceModal ? (
        <div className="learn-modal" role="dialog" aria-modal="true" aria-label={resourceModal.label}>
          <div className="learn-modal-panel">
            <header>
              <strong>{resourceModal.label}</strong>
              <button type="button" className="button-secondary" onClick={() => setResourceModal(null)}>
                Close
              </button>
            </header>
            <iframe
              title={resourceModal.label}
              sandbox="allow-scripts"
              src={resourceModal.url}
              className="learn-notes-frame"
              onLoad={syncEmbeddedTheme}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
