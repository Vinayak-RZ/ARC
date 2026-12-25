import { Suspense, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { useForms } from "../solve/useForms.js";
import { isFinished, LessonId, useDone } from "./progress.js";
import { lessonAreas, lessonById } from "./registry.js";
import "./kit/explore.css";
import { bcSubject } from "../bcSubject.js";

/** The small line drawing on a lesson's card. */
export function LessonArt({ art }) {
  if (!art) return null;
  return (
    <svg className="cx-art" viewBox="0 0 64 44" aria-hidden="true">
      <path d={art[0]} />
      <path className="is-accent" d={art[1]} />
    </svg>
  );
}

export function LessonLink({ lesson, onNavigate }) {
  const finished = isFinished(useDone(), lesson.id);
  return (
    <button type="button" className="cx-lesson" data-subject={bcSubject(lesson.area)} onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: lesson.id })}>
      <LessonArt art={lesson.art} />
      <span>
        <strong>{lesson.title}</strong>
        <span className="cx-lesson-q">{lesson.question}</span>
        <span className="cx-lesson-meta">{lesson.covers} · {finished ? <span className="cx-finished"><Check size={13} strokeWidth={2.5} aria-hidden /> Done</span> : `${lesson.minutes}\u00a0min`}</span>
      </span>
    </button>
  );
}

/** After the pictures, the same idea as a question to work out. */
function SolveLinks({ topics, onNavigate }) {
  const { forms } = useForms();
  const mine = (forms || []).filter((f) => topics?.includes(f.topic));
  if (!mine.length) return null;
  return (
    <p className="cx-solve">
      Now try one on paper:{" "}
      {mine.map((f) => <button key={f.id} type="button" className="rv-link" onClick={() => onNavigate?.({ view: "solve", focus: f.practice ? `practice-${f.id}` : f.id })}>{f.title}</button>)}
    </p>
  );
}

/** Learn, Explore: the list of lessons, or one open lesson. */
export function ExplorePage({ lessonId, onNavigate }) {
  const [find, setFind] = useState("");
  const lesson = lessonById(lessonId);
  const toList = () => onNavigate?.({ view: "learn", tab: "explore" });
  if (lesson) {
    return (
      <div className="cx-page">
        <p className="cx-back">
          <button type="button" className="rv-link" onClick={toList}><ArrowLeft size={14} aria-hidden /> All lessons</button>
          <span>{lesson.title}</span>
        </p>
        <Suspense fallback={<div className="cx-inner" aria-busy="true" style={{ minHeight: 640 }} />}>
          <LessonId.Provider value={lesson.id}><lesson.Component onDone={toList} /></LessonId.Provider>
        </Suspense>
        <SolveLinks topics={lesson.topics} onNavigate={onNavigate} />
      </div>
    );
  }
  const areas = lessonAreas(find);
  return (
    <div className="cx-page">
      <div className="cx-top">
        <p className="cx-lede">Short lessons you learn by dragging things. Each one asks a few questions and takes a few minutes.</p>
        <input type="search" className="rv-field" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a lesson or topic" aria-label="Find a lesson or topic" />
      </div>
      {areas.length ? null : <p className="cx-none" role="status">No lesson on “{find}” yet. <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "learn", tab: "revision" })}>Look on the revision map</button></p>}
      {areas.map(({ area, lessons }) => (
        <section key={area} className="cx-area-list" data-subject={bcSubject(area)} aria-label={area}>
          <h2>{area}</h2>
          <div>{lessons.map((l) => <LessonLink key={l.id} lesson={l} onNavigate={onNavigate} />)}</div>
        </section>
      ))}
    </div>
  );
}
