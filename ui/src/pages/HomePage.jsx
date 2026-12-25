import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Cog,
  Cpu,
  Gauge,
  Magnet,
  RadioTower,
  Sigma,
  SlidersHorizontal,
  Waves,
  Zap,
} from "lucide-react";
import { ExampleThumb } from "../components/ExampleThumb.jsx";
import { MascotState } from "../components/MascotState.jsx";
import { SetupGuide } from "../components/SetupGuide.jsx";
import { engineSummary } from "../lib/engineHelp.js";
import { useResizable } from "../shell/useResizable.js";
import { Splitter } from "../shell/Splitter.jsx";
import { LessonArt } from "../explore/ExplorePage.jsx";
import { startedLessons, stepsDone, useDone } from "../explore/progress.js";
import { lessonById, todaysLessons } from "../explore/registry.js";
import { useAgain } from "../solve/again.js";
import { relativeTime } from "../units/format.js";
import { displayTitle, subjectTag } from "../runDisplay.js";

const SUBJECT_META = [
  { id: "circuits", label: "Circuits", Icon: Zap },
  { id: "signals", label: "Signals", Icon: Activity },
  { id: "electronics", label: "Electronics", Icon: Cpu },
  { id: "machines", label: "Machines", Icon: Cog },
  { id: "power", label: "Power", Icon: RadioTower },
  { id: "control", label: "Control", Icon: SlidersHorizontal },
  { id: "power_electronics", label: "Power electronics", Icon: Waves },
  { id: "measurements", label: "Measurements", Icon: Gauge },
  { id: "em", label: "EM fields", Icon: Magnet },
  { id: "maths", label: "Maths for EE", Icon: Sigma },
];

const STUDIO_SHOTS = [
  { tab: "circuits", label: "Circuit Studio", note: "Draw, simulate, read waveforms" },
  { tab: "control", label: "Control Studio", note: "Step, Bode, margins" },
  { tab: "digital", label: "Digital Studio", note: "State machines and K-maps" },
  { tab: "signals", label: "Signals Studio", note: "Convolution, Fourier, s-plane" },
];

const SETUP_KEY = "arc-setup-done";

function readSetupDone() {
  try {
    return localStorage.getItem(SETUP_KEY) === "1";
  } catch {
    return false;
  }
}

/** Pack id to a real screen. Learn courses use course codes, not these pack ids. */
const SUBJECT_ROUTE = {
  circuits: { view: "studio", tab: "circuits" },
  signals: { view: "studio", tab: "signals" },
  electronics: { view: "studio", tab: "circuits" },
  machines: { view: "studio", tab: "machine" },
  power: { view: "studio", tab: "power" },
  control: { view: "studio", tab: "control" },
  power_electronics: { view: "studio", tab: "dcdc" },
  measurements: { view: "studio", tab: "bridge" },
  em: { view: "studio", tab: "smith" },
  maths: { view: "learn" },
};

export function HomePage({ runs, onRunsChange, onOpenProblem, onNavigate, seeding = false }) {
  const gridRef = useRef(null);
  const railSplit = useResizable({
    key: "home.rail", cssVar: "--rv-rail-w", axis: "x", defaultPx: 320, minPx: 260, maxPx: 560,
    side: "end", containerRef: gridRef, minOtherPx: 480,
  });
  const [examples, setExamples] = useState([]);
  const [packs, setPacks] = useState([]);
  const [engines, setEngines] = useState(null);
  const [checking, setChecking] = useState(false);
  const [setupDone, setSetupDone] = useState(readSetupDone);
  const [setupOpen, setSetupOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const recent = useMemo(() => {
    const sorted = [...runs].sort((a, b) => Number(b.modified_at || 0) - Number(a.modified_at || 0));
    const seen = new Set();
    const out = [];
    for (const run of sorted) {
      const key = displayTitle(run).trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(run);
      if (out.length === 5) break;
    }
    return out;
  }, [runs]);

  const lessonsDone = useDone();
  const started = startedLessons(lessonsDone).map(lessonById).filter(Boolean).slice(0, 2);
  const again = useAgain();
  const waiting = started.length > 0 || again.length > 0;

  const subjects = useMemo(() => {
    const base = packs.length
      ? packs.map((p) => ({ id: p.id, label: SUBJECT_META.find((s) => s.id === p.id)?.label || p.label, count: p.recipe_count }))
      : SUBJECT_META.map((s) => ({ id: s.id, label: s.label }));
    return base.map((s) => ({ ...s, Icon: SUBJECT_META.find((m) => m.id === s.id)?.Icon || Zap }));
  }, [packs]);

  useEffect(() => {
    fetch("/api/examples").then((r) => r.json()).then((d) => setExamples(d.examples || [])).catch(() => setExamples([]));
    fetch("/api/capabilities").then((r) => r.json()).then((d) => setPacks(d.packs || [])).catch(() => setPacks([]));
  }, []);

  const checkEngines = useCallback(() => {
    setChecking(true);
    return fetch("/api/engines")
      .then((r) => r.json())
      .then((d) => setEngines(d.engines || []))
      .catch(() => setEngines([]))
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    checkEngines();
  }, [checkEngines]);

  async function solveExample(id) {
    setBusy(true);
    try {
      const r = await fetch(`/api/examples/${id}/run`, { method: "POST" });
      const body = await r.json();
      if (body.run_id) {
        onRunsChange();
        onOpenProblem(body.run_id);
      }
    } finally {
      setBusy(false);
    }
  }

  const topSubjects = [...subjects].sort((a, b) => (b.count || 0) - (a.count || 0)).slice(0, 5);
  const { ready, total } = engineSummary(engines);
  const engineText = total ? `${ready} of ${total} engines ready on this machine` : "Runs on this machine";

  function finishSetup() {
    try {
      localStorage.setItem(SETUP_KEY, "1");
    } catch {
      /* private mode: the button simply shows again next time */
    }
    setSetupDone(true);
    setSetupOpen(false);
  }

  function startWith(choice) {
    finishSetup();
    if (choice === "learn") onNavigate?.({ view: "learn" });
    else if (choice === "build") onNavigate?.({ view: "studio", tab: "circuits" });
    else if (examples.length) solveExample((examples.find((e) => e.id === "rlc-step") || examples[0]).id);
    else onNavigate?.({ view: "problems" });
  }

  return (
    <div className="page-column rv-home">
      <header className="rv-hero">
        {setupDone ? (
          <button type="button" className="rv-badge" onClick={() => setSetupOpen(true)}>
            <span className="rv-badge-dot" aria-hidden="true" />
            <span>{engineText}</span>
            <span className="rv-badge-mono">Setup</span>
          </button>
        ) : null}
        <h1>Your engineering workspace.</h1>
        <p className="home-lede">Learn, solve, simulate and build. Every number is checked, or says it is not.</p>
        {setupDone ? null : (
          <div className="rv-hero-actions">
            <button type="button" className="button-primary" onClick={() => setSetupOpen(true)}>
              Get started
            </button>
            <p>{engineText}. Set up the rest, or skip it.</p>
          </div>
        )}
      </header>

      {setupOpen ? (
        <SetupGuide
          engines={engines}
          checking={checking}
          busy={busy}
          onRecheck={checkEngines}
          onStart={startWith}
          onSkip={finishSetup}
          onClose={() => setSetupOpen(false)}
        />
      ) : null}

      {examples.length ? (
        <section className="rv-try" aria-label="Example problems">
          <div className="rv-panel-head">
            <h2>Try a worked example</h2>
            <span className="rv-links">
              <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "solve" })}>Solve with your own numbers</button>
              <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "solve", focus: "practice" })}>Practise</button>
            </span>
          </div>
          <ul className="rv-shots">
            {examples.slice(0, 4).map((ex) => (
              <li key={ex.id}>
                <button type="button" className="rv-shot" disabled={busy} onClick={() => solveExample(ex.id)}>
                  <span className="rv-shot-img">
                    <ExampleThumb id={ex.id} />
                  </span>
                  <span className="rv-shot-title">{ex.title}</span>
                  <span className="rv-shot-meta">{ex.subject}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="rv-grid" ref={gridRef}>
        <section className="rv-panel" aria-labelledby="continue-heading">
          <div className="rv-panel-head">
            <h2 id="continue-heading">Continue working</h2>
            <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "problems" })}>
              All problems
            </button>
          </div>
          {seeding && recent.length === 0 && !waiting ? (
            <MascotState kind="loading" size={40} title="Preparing sample problems…" message="Checking a few recipes so this list is not empty." />
          ) : null}
          {!seeding && recent.length === 0 && !waiting ? (
            <p className="rv-empty">Nothing yet. Open a worked example above, or build something in a studio.</p>
          ) : null}
          <ul className="rv-rows">
            {started.map((l) => (
              <li key={l.id}>
                <button type="button" className="rv-row" onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: l.id })}>
                  <span className="rv-row-main">
                    <span className="rv-row-title">{l.title}</span>
                    <span className="rv-row-meta">Lesson · {stepsDone(lessonsDone, l.id).length} of {lessonsDone[l.id].total} steps</span>
                  </span>
                  <span className="rv-link">Go on</span>
                </button>
              </li>
            ))}
            {again.length ? (
              <li>
                <button type="button" className="rv-row" onClick={() => onNavigate?.({ view: "solve", focus: again.length > 1 ? "practice-again" : `practice-${again[0]}` })}>
                  <span className="rv-row-main">
                    <span className="rv-row-title">Questions to try again</span>
                    <span className="rv-row-meta">Practise · {again.length === 1 ? "one kind" : `${again.length} kinds`} went wrong last time</span>
                  </span>
                  <span className="rv-link">Try</span>
                </button>
              </li>
            ) : null}
            {recent.slice(0, waiting ? 4 : 5).map((run) => (
              <li key={run.id}>
                <button type="button" className="rv-row" onClick={() => onOpenProblem(run.id)}>
                  <span className="rv-row-main">
                    <span className="rv-row-title">
                      {displayTitle(run)}
                      {run.sample ? <span className="sample-badge">Sample</span> : null}
                    </span>
                    <span className="rv-row-meta">
                      {subjectTag(run)} · {relativeTime(run.modified_at)}
                    </span>
                  </span>
                  <span className={run.unchecked ? "rv-status is-open" : "rv-status"}>
                    {run.unchecked ? "Unchecked" : "Verified"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <aside className="rv-rail" aria-label="Quick access">
          <section className="rv-panel" aria-labelledby="subjects-heading">
            <div className="rv-panel-head">
              <h2 id="subjects-heading">Subjects</h2>
              <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "learn" })}>
                All subjects
              </button>
            </div>
            <ul className="rv-rows is-tight">
              {topSubjects.map(({ id, label, count, Icon }) => (
                <li key={id}>
                  <button type="button" className="rv-row" onClick={() => onNavigate?.(SUBJECT_ROUTE[id] || { view: "learn" })}>
                    <Icon size={16} strokeWidth={1.5} aria-hidden className="rv-row-icon" />
                    <span className="rv-row-main">
                      <span className="rv-row-title">{label}</span>
                    </span>
                    {count ? <span className="rv-row-meta">{count} kinds of problem</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="rv-panel" aria-labelledby="lessons-heading">
            <div className="rv-panel-head">
              <h2 id="lessons-heading">Learn by dragging</h2>
              <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "learn", tab: "explore" })}>
                All lessons
              </button>
            </div>
            <ul className="rv-rows is-tight">
              {todaysLessons().map((l) => (
                <li key={l.id}>
                  <button type="button" className="rv-row" onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: l.id })}>
                    <LessonArt art={l.art} />
                    <span className="rv-row-main">
                      <span className="rv-row-title">{l.title}</span>
                      <span className="rv-row-meta">{l.area}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </aside>
        <Splitter
          resizable={railSplit}
          label="Resize quick access column"
          media="(min-width: 960px)"
          frameStyle={{ position: "absolute", top: 0, bottom: 0, right: 0, width: "var(--rv-rail-w, 320px)" }}
        />
      </div>

      <section aria-labelledby="studios-heading">
        <div className="rv-panel-head">
          <h2 id="studios-heading">Build and simulate</h2>
          <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "studio" })}>
            All studios
          </button>
        </div>
        <ul className="rv-shots">
          {STUDIO_SHOTS.map((st) => (
            <li key={st.tab}>
              <button type="button" className="rv-shot" onClick={() => onNavigate?.({ view: "studio", tab: st.tab })}>
                <span className="rv-shot-img is-window">
                  <img src={`/studio-previews/${st.tab}.png`} alt="" decoding="async" />
                </span>
                <span className="rv-shot-title">{st.label}</span>
                <span className="rv-shot-meta">{st.note}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
