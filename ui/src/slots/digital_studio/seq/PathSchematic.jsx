import { fmtN, signed } from "./seqModel.js";
import { svgRich } from "../../../components/rich.jsx";

function Ff({ x, y, w = 100, h = 80, name, line1, line2, bad }) {
  const cx = x + w / 2;
  return (
    <g className={`ds-sch-ff${bad ? " is-bad" : ""}`}>
      <rect className="ds-sch-box" x={x} y={y} width={w} height={h} rx="8" />
      <text className="ds-sch-name" x={cx} y={y + 28} textAnchor="middle">
        {name}
      </text>
      <text className="ds-sch-sub" x={cx} y={y + 47} textAnchor="middle">
        {svgRich(line1)}
      </text>
      <text className="ds-sch-sub" x={cx} y={y + 62} textAnchor="middle">
        {svgRich(line2)}
      </text>
      <text className="ds-sch-pin" x={x + 7} y={y + 14}>
        D
      </text>
      <text className="ds-sch-pin" x={x + w - 7} y={y + 14} textAnchor="end">
        Q
      </text>
      <path className="ds-sch-clk" d={`M${cx - 8} ${y + h} L${cx} ${y + h - 10} L${cx + 8} ${y + h}`} />
    </g>
  );
}

function Pill({ x, y, label, ok }) {
  return (
    <g className={`ds-sch-pill ${ok ? "is-ok" : "is-bad"}`}>
      <rect x={x} y={y} width="136" height="22" rx="11" />
      <text x={x + 68} y={y + 15} textAnchor="middle">
        {label}
      </text>
    </g>
  );
}

/** FF1 -> combinational logic -> FF2 with a skewed clock, every number labelled. */
export function PathSchematic({ seq, analysis, stale }) {
  const { ff, logic, clock } = seq;
  const setup = analysis?.setup;
  const hold = analysis?.hold;
  const bad = (setup && !setup.ok) || (hold && !hold.ok);
  const late = ff.tcq_ns + logic.tmax_ns;
  const early = ff.tcq_ns + logic.tmin_ns;
  const skew = clock.skew_ns || 0;
  return (
    <svg className={`ds-sch${stale ? " is-stale" : ""}`} viewBox="0 0 830 296" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Register-to-register path" data-testid="path-schematic">
      <defs>
        <marker id="sch-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 L8 4 L0 8 z" className="ds-sch-arrowhead" />
        </marker>
      </defs>

      {/* data path */}
      <line className="ds-sch-wire" x1="190" y1="140" x2="300" y2="140" markerEnd="url(#sch-arrow)" />
      <text className="ds-sch-net" x="245" y="132" textAnchor="middle">
        Q1
      </text>
      <line className="ds-sch-wire" x1="500" y1="140" x2="600" y2="140" markerEnd="url(#sch-arrow)" />
      <text className="ds-sch-net" x="550" y="132" textAnchor="middle">
        D2
      </text>
      <line className="ds-sch-wire" x1="700" y1="140" x2="760" y2="140" />
      <text className="ds-sch-net" x="768" y="144">
        Q2
      </text>

      {/* Q1 feeds back through an inverter, so D2 changes every cycle */}
      <path className="ds-sch-wire" d="M235 140 V214 H192" fill="none" />
      <polygon className="ds-sch-gate" points="192,204 192,224 172,214" />
      <circle className="ds-sch-gate" cx="168" cy="214" r="4" />
      <path className="ds-sch-wire" d="M164 214 H64 V140 H90" fill="none" markerEnd="url(#sch-arrow)" />
      <text className="ds-sch-note" x="152" y="238">
        Q1 toggles every cycle
      </text>
      <circle className="ds-sch-dot" cx="235" cy="140" r="3" />

      {/* combinational cloud */}
      <path
        className="ds-sch-cloud"
        d="M322 178 C298 178 292 152 312 148 C306 120 336 108 356 120 C366 98 402 98 412 118 C432 106 462 118 458 142 C486 144 484 176 460 178 Z"
      />
      <text className="ds-sch-name" x="400" y="138" textAnchor="middle">
        Logic
      </text>
      <text className="ds-sch-sub" x="400" y="156" textAnchor="middle">
        {svgRich(`t_{min} ${fmtN(logic.tmin_ns)} \u00b7 t_{max} ${fmtN(logic.tmax_ns)} ns`)}
      </text>

      <Ff x={90} y={100} name="FF1" line1={`t_{cq} ${fmtN(ff.tcq_ns)} ns`} line2="launch" />
      <Ff x={600} y={100} name="FF2" line1={`t_{su} ${fmtN(ff.tsu_ns)} ns`} line2={`t_{h} ${fmtN(ff.th_ns)} ns`} bad={bad} />

      {/* arrival bracket */}
      <line className="ds-sch-dim" x1="190" y1="70" x2="600" y2="70" markerEnd="url(#sch-arrow)" markerStart="url(#sch-arrow)" />
      <rect className="ds-sch-chip-bg" x="234" y="56" width="322" height="28" rx="14" />
      <text className="ds-sch-dim-label" x="395" y="74" textAnchor="middle">
        {`D2 changes ${fmtN(early)} to ${fmtN(late)} ns after the FF1 edge`}
      </text>
      <line className="ds-sch-tick" x1="190" y1="62" x2="190" y2="78" />
      <line className="ds-sch-tick" x1="600" y1="62" x2="600" y2="78" />

      {/* clock */}
      <text className="ds-sch-net" x="14" y="258">
        CLK
      </text>
      <path className="ds-sch-wire is-clock" d="M48 254 H140 V180" fill="none" />
      <path className="ds-sch-wire is-clock" d="M140 254 H365" fill="none" />
      <polygon className="ds-sch-gate" points="365,240 365,268 391,254" />
      <path className="ds-sch-wire is-clock" d="M391 254 H650 V180" fill="none" />
      <circle className="ds-sch-dot is-clock" cx="140" cy="254" r="3" />
      <text className="ds-sch-note" x="378" y="288" textAnchor="middle">
        {`skew buffer ${signed(skew)} ns`}
      </text>
      <text className="ds-sch-pin" x="150" y="272">
        CLK1
      </text>
      <text className="ds-sch-pin" x="662" y="272">
        CLK2
      </text>

      {/* slacks at FF2 */}
      {setup ? <Pill x={680} y={190} label={`setup ${signed(setup.slack_ns)} ns`} ok={setup.ok} /> : null}
      {hold ? <Pill x={680} y={218} label={`hold ${signed(hold.slack_ns)} ns`} ok={hold.ok} /> : null}
    </svg>
  );
}
