import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  Cog,
  Cpu,
  Gauge,
  Magnet,
  RadioTower,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Waves,
  Zap,
} from "lucide-react";
import { Shortcut } from "../components/Shortcut.jsx";
import { ExampleThumb } from "../components/ExampleThumb.jsx";
import { MascotState } from "../components/MascotState.jsx";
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

const COMPOSER_PLACEHOLDER = "Describe a problem, for example: find Vout for a 10 V source across 2k and 3k in series";

function detectSubject(text) {
  const t = text.toLowerCase();
  if (t.includes("bode") || t.includes("transfer") || t.includes("compensator") || t.includes("pid")) return "control";
  if (t.includes("rectifier") || t.includes("converter") || t.includes("inverter") || t.includes("buck")) return "power_electronics";
  if (t.includes("relay") || t.includes("swing") || t.includes("fault") || t.includes("dispatch")) return "power";
  if (t.includes("fourier") || t.includes("fft") || t.includes("frequency")) return "signals";
  if (t.includes("op-amp") || t.includes("opamp") || t.includes("amplifier")) return "electronics";
  if (t.includes("bridge") || t.includes("wheatstone")) return "measurements";
  if (t.includes("transmission") || t.includes("line param") || t.includes("smith")) return "em";
  if (t.includes("laplace") || t.includes("complex")) return "maths";
  if (t.includes("motor") || t.includes("drive") || t.includes("machine")) return "machines";
  return "circuits";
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
  const [examples, setExamples] = useState([]);
  const [packs, setPacks] = useState([]);
  const [engines, setEngines] = useState(null);
  const [prompt, setPrompt] = useState("");
  const [subject, setSubject] = useState("circuits");
  const [busy, setBusy] = useState(false);
  const areaRef = useRef(null);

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

  const subjects = useMemo(() => {
    const base = packs.length
      ? packs.map((p) => ({ id: p.id, label: SUBJECT_META.find((s) => s.id === p.id)?.label || p.label, count: p.recipe_count }))
      : SUBJECT_META.map((s) => ({ id: s.id, label: s.label }));
    return base.map((s) => ({ ...s, Icon: SUBJECT_META.find((m) => m.id === s.id)?.Icon || Zap }));
  }, [packs]);

  useEffect(() => {
    fetch("/api/examples").then((r) => r.json()).then((d) => setExamples(d.examples || [])).catch(() => setExamples([]));
    fetch("/api/capabilities").then((r) => r.json()).then((d) => setPacks(d.packs || [])).catch(() => setPacks([]));
    fetch("/api/engines").then((r) => r.json()).then((d) => setEngines(d.engines || [])).catch(() => setEngines([]));
  }, []);

  const resizeArea = useCallback(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(180, Math.max(56, el.scrollHeight))}px`;
  }, []);

  useEffect(() => {
    resizeArea();
  }, [prompt, resizeArea]);

  useEffect(() => {
    if (prompt.trim()) setSubject(detectSubject(prompt));
  }, [prompt]);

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

  async function askProblem(ev) {
    ev?.preventDefault();
    if (!prompt.trim() || busy) return;
    setBusy(true);
    try {
      const r = await fetch("/api/problems", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.trim(), subject }),
      });
      const body = await r.json();
      if (body.run_id) {
        onRunsChange();
        onOpenProblem(body.run_id);
        setPrompt("");
      }
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(e) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") askProblem(e);
  }

  const topSubjects = [...subjects].sort((a, b) => (b.count || 0) - (a.count || 0)).slice(0, 5);
  const subjectLabel = subjects.find((s) => s.id === subject)?.label || "Circuits";
  const ready = engines ? engines.filter((e) => e.available).length : 0;
  const missing = engines ? engines.filter((e) => !e.available) : [];

  return (
    <div className="page-column rv-home">
      <header className="rv-hero">
        <a className="rv-badge" href="?view=settings&tab=engines" onClick={(e) => { e.preventDefault(); onNavigate?.({ view: "settings", tab: "engines" }); }}>
          <span className="rv-badge-dot" aria-hidden="true" />
          <span>Runs on this machine</span>
          <span className="rv-badge-mono">{engines ? `${ready}/${engines.length} engines` : "…"}</span>
        </a>
        <h1>Your engineering workspace.</h1>
        <p className="home-lede">Learn, solve, simulate and build. Every number is checked, or says it is not.</p>
      </header>

      <form className="rv-composer" onSubmit={askProblem}>
        <label className="visually-hidden" htmlFor="home-prompt">
          Problem prompt
        </label>
        <textarea
          id="home-prompt"
          ref={areaRef}
          className="rv-composer-text"
          value={prompt}
          placeholder={COMPOSER_PLACEHOLDER}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={onKeyDown}
          rows={2}
        />
        <div className="rv-composer-bar">
          {prompt.trim() ? (
            <span className="rv-chip is-static" title="Detected from your text">
              <Sparkles size={14} strokeWidth={1.5} aria-hidden />
              {subjectLabel}
            </span>
          ) : null}
          <span className="rv-spacer" />
          <span className="rv-shortcut hint">
            <Shortcut keys="Ctrl Enter" />
          </span>
          <button
            id="home-solve-btn"
            type="submit"
            className="button-primary rv-solve"
            disabled={busy || !prompt.trim()}
          >
            {busy ? "Solving…" : "Solve"}
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      </form>

      {examples.length ? (
        <section className="rv-try" aria-label="Example problems">
          <div className="rv-panel-head">
            <h2>Try a worked example</h2>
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

      <div className="rv-grid">
        <section className="rv-panel" aria-labelledby="continue-heading">
          <div className="rv-panel-head">
            <h2 id="continue-heading">Continue working</h2>
            <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "problems" })}>
              All problems
            </button>
          </div>
          {seeding && recent.length === 0 ? (
            <MascotState kind="loading" size={40} title="Preparing sample problems…" message="Checking a few recipes so this list is not empty." />
          ) : null}
          {!seeding && recent.length === 0 ? (
            <p className="rv-empty">Nothing yet. Describe a problem above, or open a studio to build something.</p>
          ) : null}
          <ul className="rv-rows">
            {recent.map((run) => (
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
                    {count ? <span className="rv-row-meta">{count} workflows</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="rv-panel" aria-labelledby="verify-heading">
            <div className="rv-panel-head">
              <h2 id="verify-heading">Verification</h2>
              <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "settings", tab: "engines" })}>
                Engines
              </button>
            </div>
            {engines === null ? (
              <p className="rv-empty">Checking engines…</p>
            ) : (
              <>
                <p className="rv-verify-count">
                  <strong>{ready}</strong> of {engines.length} engines ready
                </p>
                <div className="rv-meter" role="img" aria-label={`${ready} of ${engines.length} engines ready`}>
                  <span style={{ width: `${engines.length ? (ready / engines.length) * 100 : 0}%` }} />
                </div>
                <p className="rv-row-meta">
                  {missing.length
                    ? `Results that need ${missing[0].name.split(" (")[0]}${missing.length > 1 ? ` and ${missing.length - 1} more` : ""} stay Unchecked.`
                    : "Every engine is installed. Results are cross-checked."}
                </p>
              </>
            )}
          </section>
        </aside>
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
