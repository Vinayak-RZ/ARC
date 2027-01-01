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

const reasonOf = (d) => d?.fail_reason || d?.fails_reason || d?.reason || "The count does not settle within one clock period.";
const arrows = (t) => String(t || "-").replace(/->/g, "\u2192").replace(/\.\.\./g, "\u2026");
const plural = (n) => `${n} glitch${n === 1 ? "" : "es"}`;

/** The sentence on top, and the rows of the Numbers table: both counters side by side. */
export function counterFacts(analysis, status) {
  const r = analysis?.ripple;
  const y = analysis?.sync;
  const check = analysis ? status : "";
  const both = (f) => [f(r, "ripple"), f(y, "sync")];
  const verdict = (d, kind) => {
    const n = (d?.glitches || []).length;
    return d?.fails ? { value: "Fails", tone: "bad", testId: `fails-${kind}` } : { value: n ? "Glitches" : "Works", tone: n ? "bad" : "ok" };
  };
  const word = (d) => (d.fails ? "fails at this clock" : (d.glitches || []).length ? `works, with ${plural(d.glitches.length)} on DEC` : "works, with no glitches");
  const say = analysis ? `The ripple counter ${word(r)}. The synchronous counter ${word(y)}.` : "Checking both counters...";
  const rows = [
    { name: "At this clock", values: both(verdict), means: [r, y].some((d) => d?.fails) ? reasonOf(r?.fails ? r : y) : "Whether the count is right before the next clock edge.", check },
    { name: "Settles after", values: both((d, k) => ({ value: `${fmtN(d?.settle_ns, 1)} ns`, testId: `settle-${k}` })), means: "How long the count is wrong after a clock edge. Ripple waits for each bit in turn.", check },
    { name: <>Fastest clock <Sym k="fmax" /></>, values: both((d, k) => ({ value: `${fmtN(d?.fmax_mhz, 1)} MHz`, testId: `fmax-${k}` })), means: "Above this, the count is not ready in time.", check },
    { name: "Shortest period", values: both((d) => ({ value: `${fmtN(d?.min_period_ns, 2)} ns` })), means: "The same limit as a time.", check },
    { name: "Glitches on DEC", values: both((d, k) => ({ value: (d?.glitches || []).length, tone: (d?.glitches || []).length ? "bad" : "ok", testId: `glitch-count-${k}` })), means: "Times the decoder blinks for a count that is only passing through.", check },
    { name: "Critical path", values: both((d) => ({ value: arrows(d?.critical) })), means: "The slowest way through each counter.", check },
  ];
  return { say, rows };
}

export function CounterWorking({ seq, analysis }) {
  if (!analysis) return <p>Checking both counters...</p>;
  return (
    <ol className="tb-steps">
      {[
        ["ripple", "Ripple: the delay of every bit adds up", analysis.ripple],
        ["sync", "Synchronous: one clock-to-Q delay, then the AND chain", analysis.sync],
      ].map(([kind, title, data]) => (
        <li key={kind} data-testid={`formula-${kind}`}>
          <h3>{title}</h3>
          {data?.min_period_ns != null
            ? [...counterTex(kind, seq, data), { tex: `f_{\\max} = 1000 / ${fmtN(data.min_period_ns, 3)} = ${fmtN(data.fmax_mhz, 1)}\\ \\text{MHz}`, plain: `max frequency ${fmtN(data.fmax_mhz, 1)} MHz` }].map((l, i) => <Tex key={i} tex={l.tex} plain={l.plain} className="ds-formula-line" />)
            : null}
          {(data?.transients || []).some((t) => t.passes_through?.length) ? (
            <p>
              On its way it passes through wrong counts:{" "}
              {data.transients
                .filter((t) => t.passes_through?.length)
                .map((t) => `${t.from} \u2192 ${[...t.passes_through, t.to].join(" \u2192 ")}`)
                .join(", ")}
              .
            </p>
          ) : (
            <p>All bits change together, so it passes through no wrong counts.</p>
          )}
        </li>
      ))}
    </ol>
  );
}

function CounterPanel({ kind, title, data, seq, bits, cursor, stale }) {
  const wf = data?.waveforms;
  const glitches = data?.glitches || [];
  const transients = data?.transients || [];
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
  const rowH = n <= 7 ? 32 : 28;
  const decIdx = n - 1;
  return (
    <section className="tb-part" aria-label={`${title} counter results`} data-testid={`counter-${kind}`}>
      <h3>{title}</h3>
      {wf ? (
        <WaveCanvas
          rows={rows}
          tEnd={wf.t_end_ns}
          labelW={62}
          rowH={rowH}
          padT={24}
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

export function CounterResults({ seq, analysis, error, stale, cursor }) {
  return (
    <div className="ds-counter-results" data-testid="counter-results">
      {error ? (
        <p className="hint ds-error-hint" role="status" data-testid="seq-error">
          {error}
        </p>
      ) : null}
      {analysis ? (
        <div className="tb-two">
          <CounterPanel kind="ripple" title="Ripple" data={analysis.ripple} seq={seq} bits={seq.bits} cursor={cursor} stale={stale} />
          <CounterPanel kind="sync" title="Synchronous" data={analysis.sync} seq={seq} bits={seq.bits} cursor={cursor} stale={stale} />
        </div>
      ) : !error ? (
        <p className="hint">Checking both counters...</p>
      ) : null}
    </div>
  );
}
