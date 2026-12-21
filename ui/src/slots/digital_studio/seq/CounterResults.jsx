import { useMemo } from "react";
import { WaveCanvas } from "./WaveCanvas.jsx";
import { Tex } from "../../control_studio/Tex.jsx";
import { Sym } from "../../../components/rich.jsx";
import { counterTex } from "./formulas.js";
import { fmtN } from "./seqModel.js";

function countAt(byId, bits, t) {
  let c = 0;
  for (let k = 0; k < bits; k += 1) {
    let v = 0;
    for (const [te, val] of byId[`Q${k}`]?.events || []) {
      if (te <= t + 1e-9) v = Number(val) ? 1 : 0;
      else break;
    }
    c |= v << k;
  }
  return c;
}

/** The count as a bus: one segment per distinct value, intermediate counts of a ripple edge tinted. */
function busSegments(wf, bits, transients, tEnd) {
  const byId = Object.fromEntries((wf?.signals || []).map((s) => [s.id, s]));
  const times = new Set([0]);
  for (let k = 0; k < bits; k += 1) for (const [t] of byId[`Q${k}`]?.events || []) times.add(t);
  const ts = [...times].filter((t) => t < tEnd).sort((a, b) => a - b);
  const segs = [];
  ts.forEach((t0, i) => {
    const t1 = i + 1 < ts.length ? ts[i + 1] : tEnd;
    const v = countAt(byId, bits, t0 + 1e-6);
    const last = segs[segs.length - 1];
    // Only the most recent clock edge's ripple can make this a transient count.
    const q = (transients || []).filter((x) => x.edge_ns <= t0 + 1e-6).at(-1);
    const tr = q && v !== q.to && (q.passes_through || []).includes(v);
    const tone = tr ? "warn" : null;
    if (last && last.v === v && last.tone === tone) last.t1 = t1;
    else segs.push({ t0, t1, v, tone });
  });
  return segs;
}

function Chip({ label, value, tone, testId }) {
  return (
    <span className={`ds-seq-chip${tone ? ` is-${tone}` : ""}`} data-testid={testId}>
      <span>{label}</span>
      <strong>{value}</strong>
    </span>
  );
}

function CounterPanel({ kind, title, data, seq, bits, cursor, stale, availH = 0, transientsFallback }) {
  const wf = data?.waveforms;
  const glitches = data?.glitches || [];
  const transients = data?.transients || transientsFallback || [];
  const byId = useMemo(() => Object.fromEntries((wf?.signals || []).map((s) => [s.id, s])), [wf]);
  const rows = useMemo(() => {
    if (!wf) return [];
    const r = [{ key: "CLK", label: "CLK", kind: "clock", events: byId.CLK?.events }];
    for (let k = 0; k < bits; k += 1) r.push({ key: `Q${k}`, label: `Q${k}`, kind: "bit", events: byId[`Q${k}`]?.events });
    r.push({ key: "COUNT", label: "count", kind: "bus", segs: busSegments(wf, bits, transients, wf.t_end_ns) });
    r.push({ key: "DEC", label: "DEC", kind: "out", events: byId.DEC?.events });
    return r;
  }, [wf, byId, bits, transients]);
  const n = rows.length;
  const fit = availH ? Math.floor((availH - 20 - 78 - 20 - 24 - 26) / Math.max(1, n)) : 0;
  const rowH = Math.max(20, Math.min(34, fit || (n <= 6 ? 28 : n <= 7 ? 25 : n <= 8 ? 22 : 20)));
  const fails = !!data?.fails;
  const reason = data?.fail_reason || data?.fails_reason || data?.reason || "The count does not settle within one clock period.";
  const decIdx = n - 1;
  return (
    <section className="ds-counter-panel" aria-label={`${title} counter results`} data-testid={`counter-${kind}`}>
      <header className="ds-counter-head">
        <h4>{title}</h4>
        <Chip label="settles" value={`${fmtN(data?.settle_ns, 1)} ns`} testId={`settle-${kind}`} />
        <Chip label={<Sym k="fmax" />} value={`${fmtN(data?.fmax_mhz, 1)} MHz`} testId={`fmax-${kind}`} />
        <Chip label="min period" value={`${fmtN(data?.min_period_ns, 2)} ns`} />
        {fails ? (
          <span className="ds-seq-chip is-bad" data-testid={`fails-${kind}`} title={reason}>
            <strong>Fails at this clock</strong>
          </span>
        ) : glitches.length ? (
          <span className="ds-seq-chip is-bad" data-testid={`glitch-count-${kind}`}>
            <strong>{`${glitches.length} DEC glitch${glitches.length === 1 ? "" : "es"}`}</strong>
          </span>
        ) : (
          <span className="ds-seq-chip is-ok" data-testid={`glitch-count-${kind}`}>
            <strong>No glitches</strong>
          </span>
        )}
      </header>
      {data?.formula && data?.min_period_ns != null ? (
        <div className="ds-counter-formula" data-testid={`formula-${kind}`}>
          {counterTex(kind, seq, data).map((l, i) => (
            <Tex key={i} tex={l.tex} plain={l.plain} className="ds-formula-line" />
          ))}
        </div>
      ) : null}
      {data?.critical ? (
        <p className="ds-counter-line" title={data.critical}>
          <span>{`Critical path: ${data.critical.replace(/->/g, "\u2192").replace(/\.\.\./g, "\u2026")}`}</span>
        </p>
      ) : null}
      {fails ? <p className="ds-counter-line is-bad">{reason}</p> : null}
      {wf ? (
        <WaveCanvas
          rows={rows}
          tEnd={wf.t_end_ns}
          labelW={46}
          rowH={rowH}
          padT={20}
          stale={stale}
          cursor={cursor}
          ariaLabel={`${title} counter waveforms`}
          testId={`wave-${kind}`}
          under={(g) =>
            glitches.map((gl, i) => (
              <rect
                key={i}
                className="ds-glitch-band"
                data-testid={`dec-glitch-${kind}`}
                x={g.x(gl.t_start_ns) - 1}
                y={g.tops[decIdx] + 1}
                width={Math.max(4, g.x(gl.t_end_ns) - g.x(gl.t_start_ns) + 2)}
                height={g.rowH - 2}
                rx="3"
              />
            ))
          }
          over={(g) =>
            glitches.map((gl, i) => {
              const gap = i + 1 < glitches.length ? g.x(glitches[i + 1].t_start_ns) - g.x(gl.t_end_ns) : Infinity;
              const room = Math.min(gap, g.x(g.tEnd) - g.x(gl.t_end_ns));
              if (room < 52) return null;
              return (
                <text key={i} className="ds-glitch-tag" x={g.x(gl.t_end_ns) + 5} y={g.tops[decIdx] + g.rowH / 2 + 4}>
                  {room > 96 && gl.count_seen != null ? `glitch (reads ${gl.count_seen})` : "glitch"}
                </text>
              );
            })
          }
        />
      ) : null}
    </section>
  );
}

export function CounterResults({ seq, analysis, error, stale, cursor, availH }) {
  return (
    <div className="ds-counter-results" data-testid="counter-results">
      {error ? (
        <p className="hint ds-error-hint" role="status" data-testid="seq-error">
          {error}
        </p>
      ) : null}
      {analysis ? (
        <div className="ds-counter-cols">
          <CounterPanel kind="ripple" title="Ripple" data={analysis.ripple} seq={seq} bits={seq.bits} cursor={cursor} stale={stale} availH={availH} />
          <CounterPanel kind="sync" title="Synchronous" data={analysis.sync} seq={seq} bits={seq.bits} cursor={cursor} stale={stale} availH={availH} />
        </div>
      ) : !error ? (
        <p className="hint">Checking both counters...</p>
      ) : null}
    </div>
  );
}
