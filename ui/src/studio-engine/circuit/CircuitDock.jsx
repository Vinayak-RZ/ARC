import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Info } from "lucide-react";
import { CircuitWaveformPlot, TRACE_COLORS, traceColor } from "./CircuitWaveformPlot.jsx";
import { HelpButton } from "../../components/HelpButton.jsx";
import { HELP } from "./help.js";
import { dockStatus, measurementBasis } from "./dockState.js";
import { EngineInstall, SystemPicker } from "../../components/EngineInstall.jsx";
import { detectSystem, helpFor } from "../../lib/engineHelp.js";

function fmt(n, digits = 3) {
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(digits);
}

function CopyButton({ label, getText }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="cs-btn-quiet"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(getText());
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        } catch {
          /* ignore */
        }
      }}
    >
      {copied ? "Copied" : label}
    </button>
  );
}

/** Light SPICE line highlight for the netlist dock (comment / ref / number / rest). */
function NetlistLine({ text }) {
  const line = text || " ";
  if (line.trimStart().startsWith("*")) {
    return <span className="cs-nl-comment">{line}</span>;
  }
  if (/^\s*\./.test(line)) {
    return <span className="cs-nl-dir">{line}</span>;
  }
  const m = line.match(/^(\s*)([A-Za-z][\w]*)(\s+)(.*)$/);
  if (!m) return <span>{line}</span>;
  const [, lead, ref, gap, rest] = m;
  const parts = rest.split(/(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|[A-Za-z]\w*\([^)]*\))/g);
  return (
    <span>
      {lead}
      <span className="cs-nl-ref">{ref}</span>
      {gap}
      {parts.map((p, i) => {
        if (!p) return null;
        if (/^\d/.test(p)) return <span key={i} className="cs-nl-num">{p}</span>;
        if (/^[A-Za-z]\w*\(/.test(p)) return <span key={i} className="cs-nl-fn">{p}</span>;
        return <span key={i}>{p}</span>;
      })}
    </span>
  );
}

/** Why the last run failed, in full. A missing simulator also gets its install steps. */
function DockError({ error }) {
  const [system, setSystem] = useState(detectSystem);
  return (
    <div className="cs-dock-error">
      <p role="alert" data-testid="circuit-sim-error">{error.message}</p>
      {error.needsSimulator ? (
        <>
          <p>Install it with the steps for your computer, restart Arc, then run the simulation again.</p>
          <SystemPicker value={system} onChange={setSystem} />
          <EngineInstall help={helpFor("ngspice (SPICE)")} system={system} />
        </>
      ) : null}
    </div>
  );
}

/** Full-width Circuit Studio results dock: Waveforms / Measurements / Netlist. */
export function CircuitDock({
  collapsed,
  onToggle,
  tab,
  onTab,
  simBusy,
  sim,
  labVerify = null,
  simError = null,
  notice = "",
  stale = false,
}) {
  const traces = sim?.traces || [];
  const measurements = sim?.measurements || null;
  const cir = sim?.cir || "";
  const verified = Boolean(labVerify?.matched) && !stale && !simError;

  const [visible, setVisible] = useState({});

  useEffect(() => {
    if (!traces.length) {
      setVisible({});
      return;
    }
    setVisible((prev) => {
      const next = { ...prev };
      for (const t of traces) {
        if (next[t.id] === undefined) next[t.id] = Boolean(t.defaultVisible);
      }
      return next;
    });
  }, [traces]);

  const selected = useMemo(
    () => traces.filter((t) => visible[t.id]),
    [traces, visible],
  );

  const peakV = Number(measurements?.vc_peak_v ?? sim?.result?.Vc_peak_V);
  const peakMs = Number(measurements?.t_peak_ms ?? (Number(sim?.result?.t_Vc_peak_s) * 1000));
  const finalV = Number(measurements?.final_v ?? sim?.problem?.v_step ?? 10);
  const settleMs = Number(
    measurements?.settling_2pct_ms ??
      Number(sim?.result?.settling_2pct_entry_s ?? sim?.result?.settling_time_2pct_s) * 1000,
  );
  const overshoot = Number(measurements?.overshoot_pct ?? sim?.result?.overshoot_pct ?? 0);
  const showPeakPill = overshoot >= 0.5;
  const tEndMs = Number(sim?.t_end_ms || 20);

  const status = dockStatus({ busy: simBusy, error: simError, notice, sim, stale });

  const measureRows = [
    { key: "vc_peak", label: "V(c), peak", value: `${fmt(peakV)} V`, testId: "measured-vc-peak" },
    { key: "t_peak", label: "Time at peak", value: `${fmt(peakMs)} ms`, testId: "measured-t-peak" },
    { key: "final", label: "Final value", value: `${fmt(finalV)} V` },
    Number.isFinite(settleMs) && settleMs > 0
      ? { key: "settle", label: "Settling time (2%)", value: `≈ ${fmt(settleMs, 2)} ms` }
      : null,
    Number.isFinite(overshoot)
      ? { key: "os", label: "Overshoot", value: `${fmt(overshoot, 2)} %` }
      : null,
  ].filter(Boolean);

  const tableRows = [
    ...(sim?.ok ? measureRows : []).map((r) => ({ metric: r.label, value: r.value, basis: measurementBasis(sim?.engine) })),
    Number.isFinite(Number(measurements?.zeta ?? sim?.result?.zeta))
      ? {
          metric: "ζ",
          value: fmt(Number(measurements?.zeta ?? sim?.result?.zeta), 3),
          basis: "circuit constants",
        }
      : null,
    Number.isFinite(Number(measurements?.omega_n_rad_s ?? sim?.result?.omega_n_rad_s))
      ? {
          metric: "ωn",
          value: `${fmt(Number(measurements?.omega_n_rad_s ?? sim?.result?.omega_n_rad_s), 1)} rad/s`,
          basis: "circuit constants",
        }
      : null,
  ].filter(Boolean);

  return (
    <section className="cs-dock studio-results studio-circuit-results" aria-live="polite">
      <div className="cs-dock-header">
        <div className="cs-dock-tabs" role="tablist" aria-label="Results">
          {["Waveforms", "Measurements", "Netlist"].map((name) => {
            const id = name.toLowerCase();
            return (
              <button
                key={id}
                type="button"
                role="tab"
                className="cs-dock-tab"
                aria-selected={tab === id}
                onClick={() => {
                  onTab(id);
                  if (collapsed) onToggle();
                }}
              >
                {name}
              </button>
            );
          })}
        </div>
        <div className="cs-dock-status">
          <HelpButton topic={HELP.results} label="What does this mean?" testId="help-circuit-results" />
          <span className={`cs-status-dot ${status.tone}`} aria-hidden />
          <span className="cs-dock-status-text" data-testid="circuit-sim-status">{status.text}</span>
          {verified ? (
            <span className="cs-verified-pill">
              <CheckCircle2 size={13} strokeWidth={1.75} aria-hidden />
              Verified
            </span>
          ) : (
            <span className="cs-unverified-pill">
              <Info size={13} strokeWidth={1.75} aria-hidden />
              Unchecked
            </span>
          )}
          <button
            type="button"
            className="cs-btn-tool"
            aria-expanded={!collapsed}
            aria-label="Toggle results dock"
            onClick={onToggle}
          >
            {collapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>
      {!collapsed ? (
        <div className={`cs-dock-body${stale ? " is-stale" : ""}`}>
          {simError && !simBusy ? <DockError error={simError} /> : null}
          {simError && !simBusy ? null : tab === "waveforms" ? (
            !sim?.ok && !simBusy ? (
              <p className="cs-dock-empty">
                Run simulation to plot waveforms and measure peak, settling, and overshoot.
              </p>
            ) : (
              <div className="cs-wave-layout">
                <div className="cs-trace-list" role="group" aria-label="Traces">
                  {traces.length ? (
                    traces.map((tr) => (
                      <label key={tr.id} className="cs-trace-row">
                        <input
                          type="checkbox"
                          checked={Boolean(visible[tr.id])}
                          onChange={() =>
                            setVisible((v) => ({ ...v, [tr.id]: !v[tr.id] }))
                          }
                        />
                        <span className="cs-trace-name">{tr.label}</span>
                        <span
                          className="cs-trace-swatch"
                          style={{ background: TRACE_COLORS[tr.id] || traceColor(tr) }}
                          aria-hidden
                        />
                      </label>
                    ))
                  ) : (
                    <p className="cs-dock-empty">
                      {simBusy
                        ? "Waiting for traces…"
                        : "No probe traces for this circuit — check wiring, ground, and that a voltage source is present."}
                    </p>
                  )}
                </div>
                <CircuitWaveformPlot
                  traces={selected}
                  tEndMs={tEndMs}
                  peak={{ v: peakV, tMs: peakMs }}
                  finalV={finalV}
                  showPeakPill={showPeakPill}
                />
                <aside className="cs-measured answer-line" aria-label="Measured values">
                  <h3 className="cs-measured-title">Measured values</h3>
                  {sim?.ok ? (
                    <dl className="cs-measured-list tabular-nums">
                      {measureRows.map((row) => (
                        <div key={row.key} className="cs-measured-row">
                          <dt>{row.label}</dt>
                          <dd data-testid={row.testId}>{row.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="cs-dock-empty">
                      Run simulation to plot waveforms and measure peak, settling, and overshoot.
                    </p>
                  )}
                </aside>
              </div>
            )
          ) : null}

          {!simError && tab === "measurements" ? (
            <div className="cs-meas-table-wrap">
              <div className="cs-meas-table-toolbar">
                <CopyButton
                  label="Copy table"
                  getText={() =>
                    ["Metric\tValue\tBasis", ...tableRows.map((r) => `${r.metric}\t${r.value}\t${r.basis}`)].join(
                      "\n",
                    )
                  }
                />
              </div>
              {tableRows.length ? (
                <table className="cs-meas-table">
                  <thead>
                    <tr>
                      <th scope="col">Metric</th>
                      <th scope="col">Value</th>
                      <th scope="col">Basis</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableRows.map((r) => (
                      <tr key={r.metric}>
                        <td>{r.metric}</td>
                        <td className="tabular-nums">{r.value}</td>
                        <td>{r.basis}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="cs-dock-empty">Run simulation to populate measurements.</p>
              )}
            </div>
          ) : null}

          {!simError && tab === "netlist" ? (
            <div className="cs-netlist-wrap">
              <div className="cs-netlist-toolbar">
                <div className="cs-netlist-meta">
                  <span className="cs-netlist-title">SPICE netlist</span>
                  <span className="cs-netlist-hint">compiled from your drawing</span>
                </div>
                <CopyButton label="Copy netlist" getText={() => cir || ""} />
              </div>
              {cir ? (
                <pre className="cs-netlist" aria-label="SPICE netlist">
                  {cir.replace(/\n$/, "").split("\n").map((line, i) => (
                    <div key={i} className="cs-netlist-line">
                      <span className="cs-netlist-n">{i + 1}</span>
                      <NetlistLine text={line} />
                    </div>
                  ))}
                </pre>
              ) : (
                <p className="cs-dock-empty">Run simulation to compile the SPICE netlist</p>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
