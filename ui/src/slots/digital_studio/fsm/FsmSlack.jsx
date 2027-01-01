import { Tex } from "../../control_studio/Tex.jsx";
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

/** The clock, and how long each part takes. */
export function FsmClock({ params, onParams }) {
  const f = params.f_clk_mhz;
  const setF = (v) => onParams((p) => ({ ...p, f_clk_mhz: Math.max(1, Math.min(2000, +Number(v).toFixed(2))) }));
  const ff = (k) => (v) => onParams((p) => ({ ...p, ff: { ...p.ff, [k]: v } }));
  const gate = (k) => (v) => onParams((p) => ({ ...p, gates: { ...p.gates, [k]: v } }));
  return (
    <>
      <div className="ds-slack-f">
        <span>
          <Sym k="fclk" />
        </span>
        <input type="number" className="ds-slack-fnum" aria-label="Clock frequency value" min="1" step="1" value={+f.toFixed(1)} onChange={(e) => Number(e.target.value) > 0 && setF(Number(e.target.value))} />
        <em>MHz</em>
        <span className="ds-slack-period tabular-nums" data-testid="fsm-period">
          T = {fmtN(1000 / f, 2)} ns
        </span>
      </div>
      <input type="range" className="ds-param-range" aria-label="Clock frequency" min="0" max="1" step="0.002" value={toPos(Math.max(F_MIN, Math.min(F_MAX, f)))} onChange={(e) => setF(fromPos(Number(e.target.value)))} />
      <div className="ds-delays" data-testid="fsm-delays">
        <Num label="tcq" sym="tcq" value={params.ff.tcq_ns} onChange={ff("tcq_ns")} />
        <Num label="tsu" sym="tsu" value={params.ff.tsu_ns} onChange={ff("tsu_ns")} />
        <Num label="th" sym="th" value={params.ff.th_ns} onChange={ff("th_ns")} />
        <Num label="NOT" value={params.gates.not_ns} onChange={gate("not_ns")} />
        <Num label="AND" value={params.gates.and_ns} onChange={gate("and_ns")} />
        <Num label="OR" value={params.gates.or_ns} onChange={gate("or_ns")} />
      </div>
    </>
  );
}

export function slackStatus({ data, error, loading }) {
  return !data ? (error ? "Unchecked" : "Checking") : loading ? "Checking" : data.ok && data.unchecked === false ? "Verified" : "Unchecked";
}

/** One bar for each equation, from the clock edge to when its result is ready. */
export function FsmSlack({ timing, params }) {
  const { data, error, loading } = timing;
  if (!data) {
    return (
      <p role="status" data-testid={error ? "fsm-timing-error" : undefined}>
        {error ? `Timing is not available for this machine yet. ${error}` : "Working out the path delays..."}
      </p>
    );
  }
  const paths = data.paths || [];
  const scale = Math.max(1000 / params.f_clk_mhz, ...paths.map((p) => p.arrival_ns), 1) * 1.05;
  return (
    <div className={loading ? "is-refreshing" : ""} data-testid="fsm-slack">
      {paths.length ? (
        <ul className="ds-slack-list">
          {paths.map((p) => (
            <SlackRow key={p.target} p={p} scale={scale} params={params} />
          ))}
        </ul>
      ) : (
        <p data-testid="fsm-timing-note">{(data.checks || []).map((c) => c.detail).filter(Boolean).join(" ") || "No equations to time for this machine."}</p>
      )}
      <p className="ds-slack-legend">
        <i className="ds-lg is-ff" /> flip-flop <Sym k="tcq" /> <i className="ds-lg is-gate" /> logic gates <i className="ds-lg is-req" /> needed by: T {"\u2212"} <Sym k="tsu" /> <i className="ds-lg is-over" /> too late
      </p>
    </div>
  );
}

const ns = "\\ \\text{ns}";
/** The slowest path worked out with your numbers, as a list item of a `tb-steps` list. */
export function SlackStep({ timing }) {
  const d = timing.data;
  const p = (d?.paths || []).find((x) => x.critical) || null;
  if (!p) return null;
  const gate = { NOT: d.gates.not_ns, AND: d.gates.and_ns, OR: d.gates.or_ns };
  const parts = p.levels || [];
  const n = (v) => fmtN(v, 3);
  const lines = [
    ["Ready after", `t_{cq}${parts.map((l) => ` + \\text{${l}}`).join("")} = ${[d.ff.tcq_ns, ...parts.map((l) => gate[l])].map(n).join(" + ")} = ${n(p.arrival_ns)}${ns}`],
    ["Needed by", `T - t_{su} = ${n(d.period_ns)} - ${n(d.ff.tsu_ns)} = ${n(p.required_ns)}${ns}`],
    ["Slack", `${n(p.required_ns)} - ${n(p.arrival_ns)} = ${n(p.slack_ns)}${ns}`],
    ["Shortest clock period", `T_{min} = ${n(p.arrival_ns)} + ${n(d.ff.tsu_ns)} = ${n(d.min_period_ns)}${ns}`],
    ["Fastest clock", `f_{max} = 1000 / ${n(d.min_period_ns)} = ${n(d.fmax_mhz)}\\ \\text{MHz}`],
  ];
  if (d.hold) lines.push(["Hold slack", `t_{cq} + \\text{shortest logic} - t_h = ${n(d.hold.slack_ns)}${ns}`]);
  return (
    <li data-testid="slack-working">
      <h3>Time the slowest path, {p.target}</h3>
      <dl className="ds-work">
        {lines.map(([name, tex]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              <Tex tex={tex} />
            </dd>
          </div>
        ))}
      </dl>
    </li>
  );
}
