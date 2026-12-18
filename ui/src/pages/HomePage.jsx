import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Bot,
  Calculator,
  ChevronDown,
  Cog,
  Cpu,
  Gauge,
  Magnet,
  Paperclip,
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
  { id: "power_electronics", label: "Power Electronics", Icon: Waves },
  { id: "measurements", label: "Measurements", Icon: Gauge },
  { id: "em", label: "EM Fields", Icon: Magnet },
  { id: "maths", label: "Maths for EE", Icon: Sigma },
];

const COMPOSER_PLACEHOLDER = "Ask a question, solve a problem, build a circuit, or upload an assignment...";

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

/** Pack id → a real screen. Learn courses use course codes, not these pack ids. */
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
  const [prompt, setPrompt] = useState("");
  const [subject, setSubject] = useState("circuits");
  const [subjectLocked, setSubjectLocked] = useState(false);
  const [mode, setMode] = useState("solve");
  const [modeOpen, setModeOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attachNote, setAttachNote] = useState("");
  const [showExamples, setShowExamples] = useState(false);
  const areaRef = useRef(null);
  const fileRef = useRef(null);
  const recent = useMemo(() => {
    const sorted = [...runs].sort((a, b) => Number(b.modified_at || 0) - Number(a.modified_at || 0));
    const seen = new Set();
    const out = [];
    for (const run of sorted) {
      const key = displayTitle(run).trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(run);
      if (out.length === 4) break;
    }
    return out;
  }, [runs]);

  const subjects = useMemo(() => {
    if (!packs.length) return SUBJECT_META;
    return packs.map((p) => {
      const known = SUBJECT_META.find((s) => s.id === p.id);
      return { id: p.id, label: known?.label || p.label, Icon: known?.Icon || Zap };
    });
  }, [packs]);

  useEffect(() => {
    fetch("/api/examples")
      .then((r) => r.json())
      .then((d) => setExamples(d.examples || []))
      .catch(() => setExamples([]));
    fetch("/api/capabilities")
      .then((r) => r.json())
      .then((d) => setPacks(d.packs || []))
      .catch(() => setPacks([]));
  }, []);

  const resizeArea = useCallback(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(160, Math.max(44, el.scrollHeight))}px`;
  }, []);

  useEffect(() => {
    resizeArea();
  }, [prompt, resizeArea]);

  useEffect(() => {
    if (!subjectLocked && prompt.trim()) setSubject(detectSubject(prompt));
  }, [prompt, subjectLocked]);

  useEffect(() => {
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && prompt.trim()) {
        e.preventDefault();
        document.getElementById("home-solve-btn")?.click();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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
    if (mode === "build") {
      onNavigate?.({ view: "studio", tab: "circuits" });
      return;
    }
    if (mode === "agents") {
      onNavigate?.({ view: "settings", tab: "agents" });
      return;
    }
    if (!prompt.trim()) return;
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

  const subjectLabel = subjects.find((s) => s.id === subject)?.label || "Circuits";

  function onAttach(ev) {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    setAttachNote(
      `${file.name} was not attached. Paste the problem here, or open Library to ingest a PDF you have the right to use.`,
    );
  }

  return (
    <div className="page-column home-product home-dash">
      <header className="home-dash-hero">
        <h1>Your engineering workspace.</h1>
        <p className="home-dash-lede">Learn, solve, simulate and build — for Electrical Engineering.</p>
      </header>

      <form className="home-composer" onSubmit={askProblem}>
        <div className="home-composer-input">
          <Sparkles size={16} strokeWidth={1.5} aria-hidden className="home-composer-spark" />
          <label className="visually-hidden" htmlFor="home-prompt">
            Problem prompt
          </label>
          <textarea
            id="home-prompt"
            ref={areaRef}
            className="home-composer-text"
            value={prompt}
            placeholder={COMPOSER_PLACEHOLDER}
            onChange={(e) => setPrompt(e.target.value)}
            rows={1}
          />
        </div>
        <div className="home-composer-bar">
          <input ref={fileRef} type="file" className="visually-hidden" aria-label="Attach a file" tabIndex={-1} onChange={onAttach} />
          <button type="button" className="home-chip" onClick={() => fileRef.current?.click()}>
            <Paperclip size={14} strokeWidth={1.5} aria-hidden />
            Attach
          </button>
          <div className="home-mode">
            <button
              type="button"
              className="home-chip"
              aria-expanded={modeOpen}
              aria-haspopup="listbox"
              onClick={() => setModeOpen((v) => !v)}
            >
              Mode
              <ChevronDown size={14} strokeWidth={1.5} aria-hidden />
            </button>
            {modeOpen ? (
              <ul className="home-mode-menu" role="listbox" aria-label="Mode">
                {[
                  ["ask", "Ask"],
                  ["solve", "Solve"],
                  ["build", "Build"],
                  ["agents", "Agents"],
                ].map(([id, label]) => (
                  <li key={id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={mode === id}
                      onClick={() => {
                        setMode(id);
                        setModeOpen(false);
                      }}
                    >
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <button
            type="button"
            className="home-chip"
            aria-pressed={!subjectLocked}
            onClick={() => setSubjectLocked(false)}
            title={`Detected subject: ${subjectLabel}`}
          >
            <Sparkles size={14} strokeWidth={1.5} aria-hidden />
            Auto detect
          </button>
          <span className="home-composer-spacer" />
          <span className="hint home-composer-hint">
            <Shortcut keys="Ctrl Enter" />
          </span>
          <button
            id="home-solve-btn"
            type="submit"
            className="home-send"
            aria-disabled={busy || ((mode === "ask" || mode === "solve") && !prompt.trim())}
            aria-label={mode === "build" ? "Open Studios" : mode === "agents" ? "Open Agents" : "Solve"}
          >
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        {attachNote ? <p className="home-attach-note">{attachNote}</p> : null}
      </form>

      <div className="home-actions">
        <button type="button" className="home-action" onClick={() => onNavigate?.({ view: "learn" })}>
          <span className="home-action-icon"><BookOpen size={18} strokeWidth={1.5} aria-hidden /></span>
          <span className="home-action-copy">
            <span className="home-action-title">Learn <ArrowRight size={14} aria-hidden /></span>
            <span className="hint">Understand concepts with examples</span>
          </span>
        </button>
        <button type="button" className="home-action" onClick={() => document.getElementById("home-prompt")?.focus()}>
          <span className="home-action-icon"><Calculator size={18} strokeWidth={1.5} aria-hidden /></span>
          <span className="home-action-copy">
            <span className="home-action-title">Solve <ArrowRight size={14} aria-hidden /></span>
            <span className="hint">Get step-by-step solutions and checks</span>
          </span>
        </button>
        <button type="button" className="home-action" onClick={() => onNavigate?.({ view: "studio" })}>
          <span className="home-action-icon"><Activity size={18} strokeWidth={1.5} aria-hidden /></span>
          <span className="home-action-copy">
            <span className="home-action-title">Build <ArrowRight size={14} aria-hidden /></span>
            <span className="hint">Design, simulate and analyze systems</span>
          </span>
        </button>
        <button type="button" className="home-action" onClick={() => onNavigate?.({ view: "settings", tab: "agents" })}>
          <span className="home-action-icon"><Bot size={18} strokeWidth={1.5} aria-hidden /></span>
          <span className="home-action-copy">
            <span className="home-action-title">Agents <ArrowRight size={14} aria-hidden /></span>
            <span className="hint">Work with AI agents on real engineering tasks</span>
          </span>
        </button>
      </div>

      <div className="home-mid">
        <section className="home-panel" aria-labelledby="continue-heading">
          <div className="home-panel-head">
            <h2 id="continue-heading">Continue working</h2>
            <button type="button" className="home-text-link" onClick={() => onNavigate?.({ view: "problems" })}>
              View all
            </button>
          </div>
          {seeding && recent.length === 0 ? (
            <MascotState kind="loading" size={40} title="Preparing sample problems…" message="Checking a few recipes so this list is not empty." />
          ) : null}
          {!seeding && recent.length === 0 ? <p className="hint">No work yet. Ask a problem or open a Studio.</p> : null}
          <ul className="home-continue">
            {recent.map((run) => (
              <li key={run.id}>
                <button type="button" className="home-continue-row" onClick={() => onOpenProblem(run.id)}>
                  <span className="home-continue-main">
                    <span className="home-continue-title">
                      {displayTitle(run)}
                      {run.sample ? <span className="sample-badge">Sample</span> : null}
                    </span>
                    <span className="hint">
                      {run.subject || subjectTag(run)} · {relativeTime(run.modified_at)}
                    </span>
                  </span>
                  <span className={run.unchecked ? "home-verify is-open" : "home-verify"}>
                    {run.unchecked ? "Unchecked" : "Verified"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <button
          type="button"
          className="home-studio"
          onClick={() => onNavigate?.({ view: "studio" })}
        >
          <span className="home-studio-shots">
            <img src="/studio-previews/home-dcdc-light.png" alt="Buck converter studio, light theme" />
            <img src="/studio-previews/home-control-light.png" alt="Control studio with a DC motor step response" />
          </span>
          <span className="home-studio-copy">
            <strong>Studios: Interactive engineering environments</strong>
            <span className="hint">Design circuits, run simulations and analyze results.</span>
          </span>
          <ArrowRight size={16} aria-hidden />
        </button>
      </div>

      <section className="home-subjects-section" aria-labelledby="subjects-heading">
        <div className="home-panel-head">
          <h2 id="subjects-heading">Explore by subject</h2>
          <button type="button" className="home-text-link" onClick={() => onNavigate?.({ view: "learn" })}>
            All subjects
          </button>
        </div>
        <div className="home-subjects" role="list">
          {subjects.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="listitem"
              className="home-subject"
              onClick={() => onNavigate?.(SUBJECT_ROUTE[id] || { view: "learn" })}
            >
              <Icon size={18} strokeWidth={1.5} aria-hidden />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      <details className="home-examples" open={showExamples} onToggle={(e) => setShowExamples(e.currentTarget.open)}>
        <summary>Try an example</summary>
        <div className="example-list">
          {examples.slice(0, 6).map((ex) => (
            <button key={ex.id} type="button" className="example-card example-row" disabled={busy} onClick={() => solveExample(ex.id)}>
              <div className="example-thumb-frame example-thumb-wrap example-row-thumb" aria-hidden="true">
                <ExampleThumb id={ex.id} />
              </div>
              <span className="example-row-copy">
                <span className="subject-chip-muted">{ex.subject}</span>
                <span className="example-card-title">{ex.title}</span>
              </span>
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}
