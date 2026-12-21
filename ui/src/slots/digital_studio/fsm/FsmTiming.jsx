import { useEffect, useRef, useState } from "react";

const LW = 92; // label gutter
const PAD_T = 6;

function useWidth(ref, fallback = 480) {
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))));
    ro.observe(el);
    setW(Math.max(200, el.clientWidth || fallback));
    return () => ro.disconnect();
  }, [ref, fallback]);
  return w;
}

/** Step waveform for 0/1 levels; null levels (unknown) are drawn as a dashed mid line. */
function Wave({ levels, x0, cw, y, amp }) {
  const hi = y + 2;
  const lo = y + 2 + amp;
  const mid = (hi + lo) / 2;
  let d = "";
  let prev = null;
  const dashed = [];
  levels.forEach((v, i) => {
    const xa = x0 + i * cw;
    const xb = xa + cw;
    if (v == null) {
      dashed.push(<line key={i} x1={xa} x2={xb} y1={mid} y2={mid} className="ds-tg-unknown" />);
      prev = null;
      return;
    }
    const yy = v ? hi : lo;
    d += prev == null ? `M${xa},${yy} ` : prev !== v ? `L${xa},${prev ? hi : lo} L${xa},${yy} ` : "";
    d += `L${xb},${yy} `;
    prev = v;
  });
  return (
    <>
      {dashed}
      {d ? <path d={d} className="ds-tg-wave" /> : null}
    </>
  );
}

/** Bus row: equal neighbours merge into one hexagonal segment with its value inside. */
function Bus({ values, x0, cw, y, testid, amp }) {
  const segs = [];
  values.forEach((v, i) => {
    const last = segs[segs.length - 1];
    if (last && last.v === v) last.n += 1;
    else segs.push({ v, i, n: 1 });
  });
  const hi = y + 2;
  const lo = y + 2 + amp;
  const mid = (hi + lo) / 2;
  return (
    <g data-testid={testid}>
      {segs.map((s) => {
        const xa = x0 + s.i * cw + 3;
        const xb = x0 + (s.i + s.n) * cw - 3;
        const pts = `${xa},${mid} ${xa + 4},${hi} ${xb - 4},${hi} ${xb},${mid} ${xb - 4},${lo} ${xa + 4},${lo}`;
        return (
          <g key={s.i}>
            <polygon points={pts} className="ds-tg-bus" />
            <text x={(xa + xb) / 2} y={mid + 4} textAnchor="middle" className="ds-tg-text">
              {s.v}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Timing diagram of a simulation: CLK, one row per input bit, the state register as a labelled bus
 * and the outputs. Slot 0 is the reset state; slot k shows the state entered at clock edge k, the
 * input sampled at that edge and the output after it. Click a slot to put the playhead there.
 */
export function FsmTiming({ trace, diagram, inputNames, outputNames, playIdx, onPick, stale }) {
  const box = useRef(null);
  const W = useWidth(box);
  const n = trace.length + 1;
  const cw = Math.max(30, Math.min(72, Math.floor((W - LW - 10) / n)));
  const x0 = LW;
  const width = x0 + n * cw + 10;
  const mealy = diagram?.meta?.machine_type === "mealy";
  const states = diagram?.fsm?.states || [];
  const initial = states.find((s) => s.initial) || states.find((s) => s.id === trace[0]?.state);
  const outW = String(trace[0]?.output ?? "").length || 1;
  const split = outW === outputNames.length;
  const nIn = inputNames.length;

  const slotIn = (k) => (i) => (i === 0 ? null : Number(String(trace[i - 1].input).replace(/\s/g, "")[k] ?? 0));
  const stateVals = [trace[0]?.state ?? initial?.id ?? "?", ...trace.map((t) => t.next)];
  const outStr = (i) => (i === 0 ? (mealy ? null : String(initial?.output ?? "")) : String(trace[i - 1].output));
  const outAt = (k) => (i) => {
    const s = outStr(i);
    return s == null || s === "" ? null : Number(s[k] ?? 0);
  };

  const rowCount = 2 + nIn + (split ? outputNames.length : 1);
  const dense = rowCount >= 5;
  const RH = dense ? 25 : 30;
  const AMP = dense ? 13 : 16;
  let row = 0;
  const rowY = () => PAD_T + RH * row++;
  const rows = [];
  const clkY = rowY();
  rows.push({ key: "clk", label: "CLK", y: clkY });
  const inRows = inputNames.map((nm, k) => ({ key: `in${k}`, label: nIn > 1 ? nm : "in", y: rowY(), levels: Array.from({ length: n }, (_, i) => slotIn(k)(i)) }));
  const stateY = rowY();
  const outRows = split
    ? outputNames.map((nm, k) => ({ key: `out${k}`, label: nm, sub: "after clk", y: rowY(), levels: Array.from({ length: n }, (_, i) => outAt(k)(i)) }))
    : [{ key: "out", label: outputNames.join(""), sub: "after clk", y: rowY(), bus: Array.from({ length: n }, (_, i) => outStr(i) ?? "\u2014") }];
  const height = PAD_T + RH * row + 14;
  const cur = playIdx + 1;

  let clk = `M${x0},${clkY + 2 + AMP} `;
  for (let i = 0; i < n; i += 1) {
    const xa = x0 + i * cw;
    clk += `L${xa},${clkY + 2 + AMP} L${xa},${clkY + 2} L${xa + cw / 2},${clkY + 2} L${xa + cw / 2},${clkY + 2 + AMP} L${xa + cw},${clkY + 2 + AMP} `;
  }

  return (
    <div className={`ds-timing${stale ? " is-stale" : ""}`} ref={box} data-testid="fsm-timing">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Timing diagram of the simulation">
        {cur >= 0 && cur < n ? <rect x={x0 + cur * cw} y={0} width={cw} height={height - 14} className="ds-tg-now" /> : null}
        {Array.from({ length: n + 1 }, (_, i) => (
          <line key={i} x1={x0 + i * cw} x2={x0 + i * cw} y1={0} y2={height - 14} className="ds-tg-grid" />
        ))}
        {rows.map((r) => (
          <text key={r.key} x={LW - 8} y={r.y + 2 + AMP / 2 + 4} textAnchor="end" className="ds-tg-label">
            {r.label}
          </text>
        ))}
        <path d={clk} className="ds-tg-wave ds-tg-clk" />
        {inRows.map((r) => (
          <g key={r.key} className="ds-tg-in">
            <text x={LW - 8} y={r.y + 2 + AMP / 2 + 4} textAnchor="end" className="ds-tg-label">
              {r.label}
            </text>
            <Wave levels={r.levels} x0={x0} cw={cw} y={r.y} amp={AMP} />
          </g>
        ))}
        <text x={LW - 8} y={stateY + 2 + AMP / 2 + 4} textAnchor="end" className="ds-tg-label">
          state
        </text>
        <Bus values={stateVals} x0={x0} cw={cw} y={stateY} testid="timing-state" amp={AMP} />
        {outRows.map((r) => (
          <g key={r.key} className="ds-tg-out">
            <text x={LW - 8} y={r.y + 2 + AMP / 2 + 1} textAnchor="end" className="ds-tg-label">
              {r.label}
              <tspan x={LW - 8} dy="11" className="ds-tg-sub">
                {r.sub}
              </tspan>
            </text>
            {r.levels ? <Wave levels={r.levels} x0={x0} cw={cw} y={r.y} amp={AMP} /> : <Bus values={r.bus} x0={x0} cw={cw} y={r.y} amp={AMP} />}
          </g>
        ))}
        {Array.from({ length: n }, (_, i) => (
          <g key={i}>
            <text x={x0 + i * cw + cw / 2} y={height - 3} textAnchor="middle" className="ds-tg-tick">
              {i === 0 ? "reset" : `t${i}`}
            </text>
            <rect
              x={x0 + i * cw}
              y={0}
              width={cw}
              height={height}
              className="ds-tg-hit"
              data-testid={`timing-slot-${i}`}
              onClick={() => onPick(i - 1)}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}
