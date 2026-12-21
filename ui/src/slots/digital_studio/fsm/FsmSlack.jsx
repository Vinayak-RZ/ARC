import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { StatusChip } from "../logic/StatusChip.jsx";
import { HelpButton } from "../../../components/HelpButton.jsx";
import { HELP } from "../help.js";
import { Sym } from "../../../components/rich.jsx";
import { fmtN, signed } from "../seq/seqModel.js";

const F_MIN = 10;
const F_MAX = 500;
const toPos = (f) => Math.log(f / F_MIN) / Math.log(F_MAX / F_MIN);
const fromPos = (p) => F_MIN * (F_MAX / F_MIN) ** p;

function Num({ label, sym, value, onChange, step = 0.1, unit = "ns" }) {
  return (
    <label className="ds-delay">
      <span>{sym ? <Sym k={sym} /> : label}</span>
      <input
        type="number"
        aria-label={`${label} delay`}
        min="0"
        step={step}
        value={value}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v) && v >= 0) onChange(v);
        }}
      />
      <em>{unit}</em>
    </label>
  );
}

function SlackRow({ p, scale, params }) {
  const bad = p.slack_ns < 0;
  const pct = (v) => `${Math.max(0, Math.min(100, (v / scale) * 100))}%`;
  const g = params.gates;
  const gateNs = { NOT: g.not_ns, AND: g.and_ns, OR: g.or_ns };
  const segs = [{ label: <Sym k="tcq" />, ns: params.ff.tcq_ns, kind: "ff" }, ...(p.levels || []).map((l) => ({ label: l, ns: gateNs[l] ?? 0, kind: "gate" }))];
  let at = 0;
  return (
    <li className={`ds-slack-row${bad ? " is-bad" : ""}${p.critical ? " is-critical" : ""}`} data-testid={`slack-${p.target}`} data-bad={bad ? "1" : "0"} title={p.source || p.sop}>
      <div className="ds-slack-name">
        <strong>{p.target}</strong>
        <code>{p.sop}</code>
      </div>
      <div className="ds-slack-track" role="img" aria-label={`${p.target}: arrives ${fmtN(p.arrival_ns)} ns, required ${fmtN(p.required_ns)} ns`}>
        {segs.map((s, i) => {
          const left = at;
          at += s.ns;
          return (
            <span key={i} className={`ds-slack-seg is-${s.kind}`} style={{ left: pct(left), width: `${Math.max(0, (s.ns / scale) * 100)}%` }}>
              {(s.ns / scale) * 100 > 7 ? s.label : ""}
            </span>
          );
        })}
        {bad ? <span className="ds-slack-over" style={{ left: pct(p.required_ns), width: `${Math.max(0, Math.min(100, (p.arrival_ns / scale) * 100) - (p.required_ns / scale) * 100)}%` }} /> : null}
        <span className="ds-slack-req" style={{ left: pct(p.required_ns) }} />
      </div>
      <span className="ds-slack-val" data-testid={`slack-val-${p.target}`}>
        {signed(p.slack_ns, 1)} ns
      </span>
    </li>
  );
}

export function FsmSlack({ timing, params, onParams }) {
  const [open, setOpen] = useState(false);
  const { data, error, loading } = timing;
  const f = params.f_clk_mhz;
  const period = 1000 / f;
  const paths = data?.paths || [];
  const scale = Math.max(period, ...paths.map((p) => p.arrival_ns), 1) * 1.05;
  const status = !data ? (error ? "Unchecked" : "Checking") : loading ? "Checking" : data.ok && data.unchecked === false ? "Verified" : "Unchecked";
  const worst = data?.worst;
  const setF = (v) => onParams((p) => ({ ...p, f_clk_mhz: Math.max(1, Math.min(2000, +Number(v).toFixed(2))) }));
  return (
    <div className="ds-panel-body ds-slack" data-testid="fsm-slack">
      <div className="ds-slack-controls">
        <label className="ds-slack-f">
          <span className="ds-sr">Clock frequency</span>
          <span className="ds-slack-flabel">
            <Sym k="fclk" />
          </span>
          <input
            type="range"
            aria-label="Clock frequency"
            min="0"
            max="1"
            step="0.002"
            value={toPos(Math.max(F_MIN, Math.min(F_MAX, f)))}
            onChange={(e) => setF(fromPos(Number(e.target.value)))}
          />
          <input type="number" className="ds-slack-fnum" aria-label="Clock frequency value" min="1" step="1" value={+f.toFixed(1)} onChange={(e) => Number(e.target.value) > 0 && setF(Number(e.target.value))} />
          <em>MHz</em>
        </label>
        <span className="ds-slack-period tabular-nums" data-testid="fsm-period">
          T = {fmtN(period, 2)} ns
        </span>
        <button type="button" className={`ds-eq-toggle${open ? " is-open" : ""}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <ChevronRight size={14} strokeWidth={1.75} aria-hidden />
          <span>Delays</span>
        </button>
        <span className="ds-slack-chip">
          <StatusChip status={status} testId="fsm-timing-status" title="Each equation's slack is checked against the state table" />
          <HelpButton topic={HELP["fsm.timing"]} label="How to read the timing tab" extra={data?.assumptions} />
        </span>
      </div>
      {open ? (
        <div className="ds-delays" data-testid="fsm-delays">
          <Num label="tcq" sym="tcq" value={params.ff.tcq_ns} onChange={(v) => onParams((p) => ({ ...p, ff: { ...p.ff, tcq_ns: v } }))} />
          <Num label="tsu" sym="tsu" value={params.ff.tsu_ns} onChange={(v) => onParams((p) => ({ ...p, ff: { ...p.ff, tsu_ns: v } }))} />
          <Num label="th" sym="th" value={params.ff.th_ns} onChange={(v) => onParams((p) => ({ ...p, ff: { ...p.ff, th_ns: v } }))} />
          <Num label="NOT" value={params.gates.not_ns} onChange={(v) => onParams((p) => ({ ...p, gates: { ...p.gates, not_ns: v } }))} />
          <Num label="AND" value={params.gates.and_ns} onChange={(v) => onParams((p) => ({ ...p, gates: { ...p.gates, and_ns: v } }))} />
          <Num label="OR" value={params.gates.or_ns} onChange={(v) => onParams((p) => ({ ...p, gates: { ...p.gates, or_ns: v } }))} />
        </div>
      ) : null}

      {error && !data ? (
        <p className="hint ds-panel-empty" role="status" data-testid="fsm-timing-error">
          Timing is not available for this machine yet. {error}
        </p>
      ) : null}
      {!data && !error ? <p className="hint ds-panel-empty">Working out the path delays...</p> : null}
      {data ? (
        <div className={`ds-scroll${loading ? " is-refreshing" : ""}`}>
          {paths.length ? (
            <ul className="ds-slack-list">
              {paths.map((p) => (
                <SlackRow key={p.target} p={p} scale={scale} params={params} />
              ))}
            </ul>
          ) : (
            <p className="hint" data-testid="fsm-timing-note">
              {(data.checks || []).map((c) => c.detail).filter(Boolean).join(" ") || "No equations to time for this machine."}
            </p>
          )}
          <p className="ds-slack-legend">
            <i className="ds-lg is-ff" /> flip-flop <Sym k="tcq" /> <i className="ds-lg is-gate" /> logic gates <i className="ds-lg is-req" /> required: T {"\u2212"} <Sym k="tsu" /> <i className="ds-lg is-over" /> too late
          </p>
          <p className="ds-slack-foot" data-testid="fsm-fmax">
            <span className={worst && worst.slack_ns < 0 ? "is-bad" : ""}>
              <i>Worst slack</i>
              <b>{worst ? `${worst.target} ${signed(worst.slack_ns, 1)} ns` : "-"}</b>
            </span>
            <span>
              <i>Max clock frequency</i>
              <b>{`${fmtN(data.fmax_mhz, 1)} MHz`}</b>
            </span>
            <span>
              <i>Min period</i>
              <b>{`${fmtN(data.min_period_ns, 2)} ns`}</b>
            </span>
            {data.hold ? (
              <span className={data.hold.ok ? "" : "is-bad"}>
                <i>Hold slack</i>
                <b>{`${signed(data.hold.slack_ns, 1)} ns`}</b>
              </span>
            ) : null}
          </p>
          {data.assumptions?.length ? <p className="ds-slack-assume">Simple delay model; the ? button lists what it assumes.</p> : null}
        </div>
      ) : null}
    </div>
  );
}
