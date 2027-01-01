import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Expand, X } from "lucide-react";
import { marginLine } from "../../control-studio/marginFormat.js";
import { marginNote } from "./marginNote.js";
import { StepChart } from "./StepChart.jsx";
import { StatusChip } from "./StudioToolbar.jsx";
import { HelpButton } from "../../components/HelpButton.jsx";
import { HELP } from "./help.js";

const PLOT_TABS = [
  { id: "bode", label: "Bode" },
  { id: "rlocus", label: "Root locus" },
  { id: "nyquist", label: "Nyquist" },
];

const EXPAND_TABS = [...PLOT_TABS, { id: "step", label: "Step response" }];

function ExpandButton({ onClick, label, buttonRef }) {
  return (
    <button type="button" className="cs-tool-btn cs-expand-btn" onClick={onClick} ref={buttonRef} aria-label={label} title={label}>
      <Expand size={14} strokeWidth={1.75} aria-hidden />
      <span>Expand</span>
    </button>
  );
}

/** Arc draws a plot when it is first asked for, which takes a moment. The last one stays until the next is ready. */
function PlotImage({ src, ts, theme, name }) {
  const url = src ? `${src}?t=${ts}&theme=${encodeURIComponent(theme)}` : "";
  const [shown, setShown] = useState({});
  const have = shown.src === src;
  useEffect(() => {
    if (!url) return undefined;
    const next = new Image();
    // While values are being tuned live, only the ones that are rested on are drawn.
    const timer = setTimeout(() => {
      next.onload = () => setShown({ src, url });
      next.onerror = () => setShown({ src, failed: true });
      next.src = url;
    }, have ? 250 : 0);
    return () => {
      clearTimeout(timer);
      next.onload = null;
      next.onerror = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `have` only sets the delay
  }, [url, src]);
  if (!src) return <p className="cs-margins-hint">No plot.</p>;
  const waiting = !have || (!shown.failed && shown.url !== url);
  return (
    <div className="studio-export-plot-frame" aria-busy={waiting || undefined}>
      {have && shown.url ? <img src={shown.url} alt={`${name} plot`} loading="eager" /> : null}
      {have && shown.failed ? <p className="cs-margins-hint">This plot could not be drawn. Simulate again.</p> : null}
      {have ? null : <span className="cs-plot-wait">Drawing…</span>}
    </div>
  );
}

function splitValue(raw) {
  const s = String(raw ?? "—");
  if (s === "Infinite" || s.includes("No crossover") || s === "Not defined") {
    return { num: s, unit: "", textual: true };
  }
  const m = s.match(/^([\d.]+)\s*(.*)$/);
  if (m) return { num: m[1], unit: m[2] || "", textual: false };
  return { num: s, unit: "", textual: false };
}

function MarginsStrip({ margins, stale }) {
  if (!margins) {
    return <p className="cs-margins-hint">Run a simulation to see the margins.</p>;
  }
  if (margins.ok === false && margins.error === "python-control missing") {
    return (
      <p className="cs-margins-hint">
        Install the <strong>control</strong> extra to analyze margins.
      </p>
    );
  }
  const m = marginLine(margins);
  const tips = margins.margin_tooltips || {};
  const rows = [
    { label: "Gain margin", value: m.gm, tip: tips.gm_db },
    { label: "Phase margin", value: m.pm, tip: tips.pm_deg },
    { label: "Gain crossover", value: m.wcg, tip: tips.wcg },
    { label: "Phase crossover", value: m.wcp, tip: tips.wcp },
  ];
  return (
    <dl className="studio-margins">
      {rows.map(({ label, value, tip }) => {
        const { num, unit, textual } = splitValue(value);
        return (
          <div className="studio-margin" key={label}>
            <dt>{label}</dt>
            <dd className={stale ? "is-muted" : undefined}>
              {textual ? (
                <span className="is-textual">{num}</span>
              ) : (
                <>
                  <span className="num tabular-nums">{num}</span>
                  {unit ? <span className="unit">{unit}</span> : null}
                </>
              )}
            </dd>
            {tip ? (
              <p className="studio-margin-meta" title={tip}>
                {tip}
              </p>
            ) : null}
          </div>
        );
      })}
    </dl>
  );
}

function responseTitle(data) {
  return data?.input && data.input !== "step" ? `${data.input[0].toUpperCase()}${data.input.slice(1)} response` : "Step response";
}

function useUiTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute("data-theme") || "light");
  useEffect(() => {
    const obs = new MutationObserver(() => {
      setTheme(document.documentElement.getAttribute("data-theme") || "light");
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);
  return theme;
}

export function ResultsDock({ results, stepData, margins, stale, status, sessionId, onResimulate, onSimulate }) {
  const [tab, setTab] = useState("bode");
  const [windowS, setWindowS] = useState("auto");
  // Expanded view: which plot is open large (null = closed) and the element to portal it into.
  const [expanded, setExpanded] = useState(null);
  const [host, setHost] = useState(null);
  const asideRef = useRef(null);
  const returnFocus = useRef(null);
  const closeRef = useRef(null);
  const uiTheme = useUiTheme();
  const ts = results?.ts || Date.now();
  const src = results ? results[tab] : null;

  function openExpanded(id, trigger) {
    returnFocus.current = trigger || null;
    setHost(asideRef.current?.closest(".cs-ctl") || null);
    setExpanded(id);
  }

  function closeExpanded() {
    setExpanded(null);
    returnFocus.current?.focus?.();
  }

  useEffect(() => {
    if (!expanded) return undefined;
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setExpanded(null);
        returnFocus.current?.focus?.();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [expanded]);

  function pickWindow(choice) {
    setWindowS(choice);
    if (!sessionId) return;
    const body = choice === "auto" ? { t_final: "auto" } : { t_final: Number(choice) };
    fetch(`/api/control-studio/sessions/${sessionId}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
      .then((r) => r.json())
      .then((sim) => onResimulate?.(sim))
      .catch(() => {});
  }

  return (
    <aside
      ref={asideRef}
      className={`studio-results${stale ? " is-stale" : ""}${results ? "" : " is-empty"}`}
      aria-label="Results"
    >
      <div className="studio-results-layout">
        <div className="studio-results-head">
          <h3>Results</h3>
          <HelpButton topic={HELP.results} label="What does this mean?" testId="help-results" />
          <span className="studio-results-note">{marginNote(margins)}</span>
          <StatusChip status={status} testId="cs-results-status" />
        </div>
        {!results ? (
          <div className="studio-results-empty">
            <p className="studio-results-placeholder cs-margins-hint">
              {status === "Checking"
                ? "Working out the step response and stability margins…"
                : "No results yet. Simulate to see the step response, Bode plot and stability margins."}
            </p>
            {status === "Checking" ? null : (
              <button type="button" className="cs-btn cs-btn-secondary" onClick={onSimulate}>
                Run simulation
              </button>
            )}
          </div>
        ) : (
          <div className="studio-results-body">
            {stale ? (
              <p className="cs-stale-banner" role="status">
                Diagram changed since this run. Simulate to update.
              </p>
            ) : null}
            <div className="studio-results-dim">
              {results.reasons?.map((reason) => (
                <p key={reason} className="cs-margins-hint cs-unchecked-reason" style={{ color: "var(--ee-semantic-warn-text)" }}>
                  Unchecked: {reason}.
                </p>
              ))}
              <MarginsStrip margins={margins} stale={stale} />
              <div className="studio-results-stage is-step">
                {stepData ? (
                  <StepChart
                    data={stepData}
                    title={responseTitle(stepData)}
                    margins={margins}
                    windowS={windowS}
                    onWindowChange={pickWindow}
                    headActions={
                      <ExpandButton label="Expand step response" onClick={(e) => openExpanded("step", e.currentTarget)} />
                    }
                  />
                ) : (
                  <p className="cs-margins-hint">No step data.</p>
                )}
              </div>
              <div className="studio-results-stage is-aux">
                <div className="studio-results-chart-head">
                  <div className="studio-window-segment" role="tablist" aria-label="Second plot">
                    {PLOT_TABS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={tab === t.id}
                        className={tab === t.id ? "is-active" : ""}
                        onClick={() => setTab(t.id)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <ExpandButton label="Expand plot" onClick={(e) => openExpanded(tab, e.currentTarget)} />
                </div>
                <PlotImage src={src} ts={ts} theme={uiTheme} name={tab} />
              </div>
            </div>
          </div>
        )}
      </div>
      {expanded && host
        ? createPortal(
            <div className="cs-expand-overlay" role="dialog" aria-modal="true" aria-label="Expanded plot" data-testid="cs-expand-overlay">
              <div className="cs-expand-head">
                <div className="studio-window-segment" role="tablist" aria-label="Plot">
                  {EXPAND_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={expanded === t.id}
                      className={expanded === t.id ? "is-active" : ""}
                      onClick={() => setExpanded(t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <button type="button" className="cs-tool-btn cs-expand-close" onClick={closeExpanded} ref={closeRef} aria-label="Close">
                  <X size={14} strokeWidth={1.75} aria-hidden />
                  <span>Close</span>
                </button>
              </div>
              <div className={`cs-expand-body${expanded === "step" ? " studio-results-stage is-step" : ""}`}>
                {expanded === "step" ? (
                  stepData ? (
                    <StepChart data={stepData} margins={margins} windowS={windowS} onWindowChange={pickWindow} title={null} />
                  ) : (
                    <p className="cs-margins-hint">No step data.</p>
                  )
                ) : (
                  <PlotImage src={results?.[expanded]} ts={ts} theme={uiTheme} name={expanded} />
                )}
              </div>
            </div>,
            host,
          )
        : null}
    </aside>
  );
}
