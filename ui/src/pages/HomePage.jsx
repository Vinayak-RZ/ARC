import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Shortcut } from "../components/Shortcut.jsx";
import { ExampleThumb } from "../components/ExampleThumb.jsx";
import { MascotState } from "../components/MascotState.jsx";
import { ArcMascot } from "../mascot/index.js";
import { relativeTime } from "../units/format.js";
import { displayTitle, subjectTag } from "../runDisplay.js";

const PLACEHOLDERS = [
  "Find Vout for a 10 V divider with 1 kΩ and 1 kΩ…",
  "Step response for a first-order plant…",
  "Clearing angle after a fault on an SMIB machine…",
];

function detectSubject(text) {
  const t = text.toLowerCase();
  if (t.includes("bode") || t.includes("transfer") || t.includes("compensator")) return "control";
  if (t.includes("rectifier") || t.includes("converter") || t.includes("inverter")) return "power_electronics";
  if (t.includes("relay") || t.includes("swing") || t.includes("fault") || t.includes("dispatch")) return "power";
  if (t.includes("fourier") || t.includes("fft") || t.includes("frequency")) return "signals";
  if (t.includes("op-amp") || t.includes("opamp") || t.includes("amplifier")) return "electronics";
  if (t.includes("bridge") || t.includes("wheatstone")) return "measurements";
  if (t.includes("transmission") || t.includes("line param")) return "em";
  if (t.includes("laplace") || t.includes("complex")) return "maths";
  if (t.includes("motor") || t.includes("drive")) return "machines";
  return "circuits";
}

export function HomePage({
  runs,
  onRunsChange,
  onOpenProblem,
  seeding = false,
}) {
  const [examples, setExamples] = useState([]);
  const [packs, setPacks] = useState([]);
  const [prompt, setPrompt] = useState("");
  const [subject, setSubject] = useState("circuits");
  const [subjectLocked, setSubjectLocked] = useState(false);
  const [examplePack, setExamplePack] = useState(null);
  const [showAllExamples, setShowAllExamples] = useState(false);
  const [popover, setPopover] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastUnchecked, setLastUnchecked] = useState(null);
  const [phIndex, setPhIndex] = useState(0);
  const areaRef = useRef(null);
  const recent = [...runs]
    .sort((a, b) => Number(b.modified_at || 0) - Number(a.modified_at || 0))
    .slice(0, 3);

  const filteredExamples = useMemo(() => {
    if (!examplePack) return examples;
    return examples.filter((ex) => ex.pack === examplePack);
  }, [examples, examplePack]);

  const visibleExamples = useMemo(() => {
    if (examplePack || showAllExamples) return filteredExamples;
    return filteredExamples.slice(0, 6);
  }, [filteredExamples, examplePack, showAllExamples]);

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

  useEffect(() => {
    const t = setInterval(() => setPhIndex((i) => (i + 1) % PLACEHOLDERS.length), 5000);
    return () => clearInterval(t);
  }, []);

  const resizeArea = useCallback(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(200, Math.max(56, el.scrollHeight))}px`;
  }, []);

  useEffect(() => {
    resizeArea();
  }, [prompt, resizeArea]);

  useEffect(() => {
    if (!subjectLocked) setSubject(detectSubject(prompt));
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
    if (!prompt.trim()) return;
    setBusy(true);
    setLastUnchecked(null);
    try {
      const r = await fetch("/api/problems", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.trim(), subject }),
      });
      const body = await r.json();
      if (body.run_id) {
        setLastUnchecked(Boolean(body.unchecked));
        onRunsChange();
        onOpenProblem(body.run_id);
        setPrompt("");
      }
    } finally {
      setBusy(false);
    }
  }

  const subjectLabel = packs.find((s) => s.id === subject)?.label || "Circuits";
  const mascotMode = busy ? "thinking" : prompt.trim() ? "listening" : lastUnchecked === true ? "warning" : lastUnchecked === false ? "success" : "ambient";

  function selectPack(packId) {
    setSubject(packId);
    setSubjectLocked(true);
    setExamplePack(packId);
    setShowAllExamples(false);
  }

  return (
    <div className="page-column home-product">
      <header className="page-header page-header-row home-header-with-mascot">
        <div className="page-header-copy">
          <h1>Ask a problem</h1>
          <p className="home-lede">Arc checks answers with real engines. Your agent can edit the same problem.</p>
        </div>
        <ArcMascot mode={mascotMode} size={56} label="Arc" arrive />
      </header>
      <form className="composer-card composer-card-compact" onSubmit={askProblem}>
        <div className="composer-top">
          <div className="subject-chip-wrap" onBlur={() => setTimeout(() => setPopover(false), 150)}>
            <button
              type="button"
              className="subject-chip"
              aria-expanded={popover}
              aria-haspopup="listbox"
              aria-label={`Subject: ${subjectLabel}`}
              onClick={() => setPopover((v) => !v)}
            >
              {subjectLabel}
              <ChevronDown size={14} strokeWidth={1.5} />
            </button>
            {popover ? (
              <ul className="subject-popover" role="listbox">
                {packs.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={subject === s.id}
                      onClick={() => {
                        setSubject(s.id);
                        setSubjectLocked(true);
                        setPopover(false);
                      }}
                    >
                      {s.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
        <label className="visually-hidden" htmlFor="home-prompt">
          Problem prompt
        </label>
        <textarea
          id="home-prompt"
          ref={areaRef}
          className="composer-input composer-input-inset"
          value={prompt}
          placeholder={PLACEHOLDERS[phIndex]}
          onChange={(e) => setPrompt(e.target.value)}
          rows={2}
        />
        <div className="composer-footer">
          <span className="hint">
            Press <Shortcut keys="Ctrl Enter" /> to solve
          </span>
          <button id="home-solve-btn" type="submit" className="button-primary button-compact" disabled={busy || !prompt.trim()}>
            Solve
          </button>
        </div>
      </form>
      <section className="home-section">
        <h2>Try an example</h2>
        {packs.length > 0 ? (
          <div className="library-domain-chips home-pack-chips" role="group" aria-label="Filter examples by pack">
            <button
              type="button"
              className={examplePack ? "chip" : "chip is-pressed"}
              onClick={() => {
                setExamplePack(null);
                setShowAllExamples(false);
              }}
            >
              All
            </button>
            {packs.map((p) => (
              <button
                key={p.id}
                type="button"
                className={examplePack === p.id ? "chip is-pressed" : "chip"}
                onClick={() => selectPack(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        ) : null}
        <div className="example-list">
          {visibleExamples.map((ex) => (
            <button
              key={ex.id}
              type="button"
              className="example-card example-row"
              disabled={busy}
              onClick={() => solveExample(ex.id)}
            >
              <div className="example-thumb-frame example-thumb-wrap example-row-thumb" aria-hidden="true">
                <ExampleThumb id={ex.id} />
              </div>
              <span className="example-row-copy">
                <span className="subject-chip-muted">{ex.subject}</span>
                <span className="example-card-title">{ex.title}</span>
                <span className="hint">{ex.caption}</span>
              </span>
            </button>
          ))}
        </div>
        {!examplePack && !showAllExamples && examples.length > 6 ? (
          <button type="button" className="button-secondary home-show-all-examples" onClick={() => setShowAllExamples(true)}>
            Show all ({examples.length})
          </button>
        ) : null}
      </section>
      <section className="home-section home-collab" aria-labelledby="home-collab-title">
        <h2 id="home-collab-title">You and the agent</h2>
        <ol className="home-collab-beats">
          <li>
            <strong>Agent builds</strong>
            <span className="hint">Places the circuit and derives the peak.</span>
          </li>
          <li>
            <strong>You edit</strong>
            <span className="hint">Change a part. The old derivation goes out of date.</span>
          </li>
          <li>
            <strong>The lab decides</strong>
            <span className="hint">ngspice agrees, or it flags the difference.</span>
          </li>
        </ol>
        <button type="button" className="button-secondary" disabled={busy} onClick={() => solveExample("rlc-step")}>
          Open the series RLC step
        </button>
      </section>
      {seeding && recent.length === 0 ? (
        <section className="home-section">
          <MascotState kind="loading" size={56} title="Preparing sample problems…" message="Checking a few recipes so Recent is not empty." />
        </section>
      ) : null}
      {recent.length > 0 ? (
        <section className="home-section continue-section">
          <h2>Continue</h2>
          <ul className="home-continue-rows">
            {recent.map((run) => (
              <li key={run.id}>
                <button type="button" className="home-continue-row" onClick={() => onOpenProblem(run.id)}>
                  <span className="subject-chip-muted">{run.subject || subjectTag(run)}</span>
                  <span className="home-continue-main">
                    <span className="example-card-title">
                      {displayTitle(run)}
                      {run.sample ? <span className="sample-badge">Sample</span> : null}
                    </span>
                    <span className="hint continue-meta">{relativeTime(run.modified_at)}</span>
                  </span>
                  <span className={run.unchecked ? "status-badge unchecked" : "status-badge checked"}>
                    {run.unchecked ? "Unchecked" : "Checked"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}