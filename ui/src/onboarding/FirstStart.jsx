import { useCallback, useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { bcSubject } from "../bcSubject.js";
import { Command } from "../components/Command.jsx";
import { LESSONS } from "../explore/registry.js";
import { useDone } from "../explore/progress.js";
import { detectSystem, helpFor } from "../lib/engineHelp.js";
import { useHosted } from "../lib/hosted.js";
import { useLayout } from "../store.js";
import { closeSteps, finish, touch } from "./firstStart.js";
import { getProfile, hasProfile, NAME_MAX, SUBJECTS, suggestLesson } from "./profile.js";
import "./first-start.css";

const LAST = 2;
const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];
const artOf = (subject) => LESSONS.find((l) => bcSubject(l.area) === subject)?.art || [];

/** A lesson's line drawing. */
function Art({ paths, className }) {
  return (
    <svg className={className} viewBox="2 2 60 40" aria-hidden="true">
      {paths.map((d, i) => <path key={i} d={d} pathLength="1" />)}
    </svg>
  );
}

function You({ me, change, title }) {
  const railRef = useRef(null);
  function slide(e) {
    if (e.type === "pointermove" && !e.buttons) return;
    const r = railRef.current.getBoundingClientRect();
    change({ semester: Math.min(8, Math.max(1, Math.ceil(((e.clientX - r.left) / r.width) * 8))) });
  }
  return (
    <div className="fs-you">
      <div className="fs-name">
        <h1 ref={title} tabIndex={-1}>Hi, I’m</h1>
        <input
          aria-label="First name"
          value={me.name}
          maxLength={NAME_MAX}
          placeholder="your name"
          autoComplete="given-name"
          spellCheck={false}
          onChange={(e) => change({ name: e.target.value })}
        />
      </div>
      <fieldset className="fs-sem" data-picked={me.semester ? "" : undefined} style={{ "--k": me.semester || 0 }}>
        <legend>{me.semester ? `in semester ${me.semester}.` : "in semester"}</legend>
        <div className="fs-rail" ref={railRef} onPointerDown={slide} onPointerMove={slide}>
          <i className="fs-bead" aria-hidden="true" />
          {SEMESTERS.map((n) => (
            <label key={n}>
              <input type="radio" name="semester" aria-label={`Semester ${n}`} checked={me.semester === n} onChange={() => change({ semester: n })} />
              <span>{n}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

function Likes({ me, change, title }) {
  const flip = (key) =>
    change({ favourites: me.favourites.includes(key) ? me.favourites.filter((k) => k !== key) : [...me.favourites, key] });
  return (
    <fieldset className="fs-likes">
      <legend><h1 ref={title} tabIndex={-1}>What do you like?</h1></legend>
      <div className="fs-tiles">
        {SUBJECTS.map(([key, name]) => (
          <label key={key} className="fs-tile" data-subject={key}>
            <input type="checkbox" checked={me.favourites.includes(key)} onChange={() => flip(key)} />
            <Art className="fs-tile-art" paths={artOf(key)} />
            <b>{name}</b>
            <span className="fs-tick" aria-hidden="true"><Check strokeWidth={4} /></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Is the circuit simulator here? One line, or the one command that installs it. */
function Computer({ simulator, check }) {
  const hosted = useHosted();
  const { state, again } = simulator;
  if (hosted) return <p className="fs-computer" role="status">Nothing to install.</p>;
  if (state === "ready") return <p className="fs-computer" role="status"><Check strokeWidth={4} aria-hidden /> This computer is ready.</p>;
  if (state === "checking" && !again) return <p className="fs-computer" role="status">Checking this computer.</p>;
  const install = helpFor("spice").install[detectSystem()];
  return (
    <div className="fs-missing">
      <p role="status">
        {state === "checking"
          ? "Checking again."
          : state === "silent"
            ? "Arc could not check this computer. You can still start."
            : again
              ? "The circuit simulator is still not here. Restart Arc after installing it."
              : "One thing to install: ngspice, which runs your circuits."}
      </p>
      {state === "silent" ? null : <Command text={install.at(-1).text} />}
      {state !== "silent" && install.length > 1 ? <p>It needs Scoop. Settings shows how to get that first.</p> : null}
      <button type="button" className="fs-pill is-block" disabled={state === "checking"} onClick={check}>Check again</button>
    </div>
  );
}

function Ready({ me, title, lesson, simulator, check }) {
  return (
    <div className="fs-ready">
      <div>
        <h1 ref={title} tabIndex={-1}>{me.name.trim() ? `Ready, ${me.name.trim()}.` : "Ready."}</h1>
        <Computer simulator={simulator} check={check} />
        <p className="fs-first">Start with <b>{lesson.title}</b>. {lesson.question}</p>
      </div>
      <Art key={lesson.id} className="fs-art" paths={lesson.art || []} />
    </div>
  );
}

function useSimulator() {
  const [simulator, setSimulator] = useState({ state: "checking", again: false });
  const check = useCallback(async (again) => {
    setSimulator({ state: "checking", again });
    try {
      const r = await fetch("/api/engines", { signal: AbortSignal.timeout(8000) });
      const row = (await r.json()).engines.find((e) => /spice/i.test(e.name));
      setSimulator({ state: row.available ? "ready" : "missing", again });
    } catch {
      setSimulator({ state: "silent", again });
    }
  }, []);
  useEffect(() => { check(false); }, [check]);
  return [simulator, () => check(true)];
}

/** What a student meets once, the first time Arc opens: who they are, what they like, and a place to begin. */
export default function FirstStart() {
  const [again] = useState(hasProfile); // opened from Settings
  const [step, setStep] = useState(0);
  const [me, setMe] = useState(getProfile);
  const [simulator, check] = useSimulator();
  const done = useDone();
  const title = useRef(null);
  const moved = useRef(false);
  const change = (patch) => setMe((now) => ({ ...now, ...patch }));

  useEffect(() => {
    if (moved.current) title.current?.focus();
  }, [step]);
  const go = (to) => {
    moved.current = true;
    setStep(to);
  };

  const lesson = suggestLesson(LESSONS, done, me) || LESSONS.find((l) => l.id === "charging-ringing");
  const answered = step === 0 ? me.name.trim() || me.semester : me.favourites.length > 0;

  function home() {
    useLayout.setState({ view: "home" });
    finish(me, again ? "/?view=home" : null);
  }
  function startLesson() {
    useLayout.setState({ view: "learn", learnSubjectId: null, learnTab: "explore", revisionFocus: lesson.id });
    finish(me, `/?view=learn&tab=explore&focus=${lesson.id}`);
  }

  return (
    <main
      className="fs"
      data-step={step}
      data-subject={step === LAST ? bcSubject(lesson.area) : "circuits"}
      onPointerDownCapture={touch}
      onKeyDownCapture={touch}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (step === LAST) startLesson();
          else go(step + 1);
        }}
      >
        <header className="fs-top">
          <strong>Arc</strong>
          <span>Step {step + 1} of {LAST + 1}</span>
          {again ? (
            <button type="button" className="fs-quiet" onClick={closeSteps}>Close</button>
          ) : step < LAST ? (
            <button type="button" className="fs-quiet" onClick={home}>Skip all</button>
          ) : null}
        </header>
        {step === 0 ? <You me={me} change={change} title={title} /> : null}
        {step === 1 ? <Likes me={me} change={change} title={title} /> : null}
        {step === LAST ? <Ready me={me} title={title} lesson={lesson} simulator={simulator} check={check} /> : null}
        <footer className="fs-foot">
          {step === 0 ? <p>Your answers stay on this device.</p> : <button type="button" className="fs-pill is-block" onClick={() => go(step - 1)}>Back</button>}
          <span className="fs-end">
            {step === LAST ? <button type="button" className="fs-pill is-block" onClick={home}>Go to Home</button> : null}
            <button type="submit" className="fs-pill">{step === LAST ? "Start" : answered ? "Next" : "Skip this"}</button>
          </span>
        </footer>
      </form>
    </main>
  );
}
