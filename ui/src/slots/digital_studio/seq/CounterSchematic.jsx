const CELL = 100;
const X0 = 44;
const FF_Y = 86;

function valueAt(events, t) {
  let v = 0;
  for (const [te, val] of events || []) {
    if (te <= t + 1e-9) v = Number(val) ? 1 : 0;
    else break;
  }
  return v;
}

/** Which FFs changed output within `pulse` ns before the cursor, and every Q at the cursor. */
export function stateAt(wf, bits, t, pulse) {
  const byId = Object.fromEntries((wf?.signals || []).map((s) => [s.id, s]));
  const active = new Set();
  const values = [];
  for (let k = 0; k < bits; k += 1) {
    const ev = byId[`Q${k}`]?.events || [];
    values.push(t == null ? null : valueAt(ev, t));
    if (t == null) continue;
    for (let i = 1; i < ev.length; i += 1) {
      if (ev[i][1] !== ev[i - 1][1] && ev[i][0] <= t && t < ev[i][0] + pulse) active.add(k);
    }
  }
  return { active, values };
}

function CounterSvg({ kind, bits, decode, active, values, bad, title, sub }) {
  const n = bits;
  const ripple = kind === "ripple";
  const decX = X0 + n * CELL + 6;
  const width = decX + 84;
  const top = ripple ? 62 : 14;
  const height = ripple ? 148 : 224;
  const busY = 176;
  const clkBusY = 206;
  const cells = Array.from({ length: n }, (_, k) => X0 + k * CELL);
  return (
    <svg className="ds-sch ds-sch-counter" viewBox={`0 ${top} ${width} ${height}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`${title} counter schematic`} data-testid={`schematic-${kind}`}>
      <defs>
        <marker id={`arr-${kind}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0 0 L8 4 L0 8 z" className="ds-sch-arrowhead" />
        </marker>
      </defs>

      {/* clock distribution */}
      <text className="ds-sch-net" x="6" y={ripple ? FF_Y + 52 : clkBusY + 4}>
        CLK
      </text>
      {ripple ? (
        <path className="ds-sch-wire is-clock" d={`M34 ${FF_Y + 48} H${X0 + 8}`} fill="none" markerEnd={`url(#arr-${kind})`} />
      ) : (
        <path className="ds-sch-wire is-clock" d={`M34 ${clkBusY} H${cells[n - 1] + 6}`} fill="none" />
      )}

      {/* AND chain of the synchronous counter */}
      {!ripple
        ? cells.map((x0, k) => {
            if (k === 0) return <text key="t0" className="ds-sch-pin" x={x0 + 44} y={FF_Y - 8} textAnchor="middle">T=1</text>;
            if (k === 1)
              return (
                <path key="t1" className="ds-sch-wire" d={`M${cells[0] + 80} ${FF_Y + 18} V${FF_Y - 18} H${x0 + 44} V${FF_Y}`} fill="none" markerEnd={`url(#arr-${kind})`} />
              );
            const prev = cells[k - 1];
            return (
              <g key={`and${k}`}>
                <rect className="ds-sch-gatebox" x={x0 + 24} y={26} width="40" height="28" rx="6" />
                <text className="ds-sch-pin" x={x0 + 44} y={44} textAnchor="middle">
                  &amp;
                </text>
                <path className="ds-sch-wire" d={`M${x0 + 44} 54 V${FF_Y}`} fill="none" markerEnd={`url(#arr-${kind})`} />
                <path className="ds-sch-wire" d={`M${prev + 80} ${FF_Y + 18} V48 H${x0 + 24}`} fill="none" />
                {k === 2 ? (
                  <>
                    <path className="ds-sch-wire" d={`M${x0 + 4} 34 H${x0 + 24}`} fill="none" />
                    <text className="ds-sch-pin" x={x0 + 1} y={30} textAnchor="end">
                      Q0
                    </text>
                  </>
                ) : (
                  <path className="ds-sch-wire" d={`M${prev + 44} 66 H${x0 + 12} V34 H${x0 + 24}`} fill="none" />
                )}
              </g>
            );
          })
        : null}

      {cells.map((x0, k) => {
        const on = active.has(k);
        const v = values[k];
        return (
          <g key={k} className={`ds-sch-ff${on ? " is-active" : ""}${v === 1 ? " is-high" : ""}`} data-testid={`ff-${kind}-${k}`} data-active={on ? "1" : "0"}>
            <rect className="ds-sch-box" x={x0 + 16} y={FF_Y} width="56" height="60" rx="8" />
            <text className="ds-sch-name" x={x0 + 44} y={FF_Y + 24} textAnchor="middle">
              {`T${k}`}
            </text>
            <text className="ds-sch-sub" x={x0 + 44} y={FF_Y + 42} textAnchor="middle">
              {v == null ? `Q${k}` : `Q${k} = ${v}`}
            </text>
            <path className="ds-sch-clk" d={`M${x0 + 16} ${FF_Y + 40} L${x0 + 26} ${FF_Y + 48} L${x0 + 16} ${FF_Y + 56}`} />
            {/* Q tap down to the decoder bus */}
            <path className="ds-sch-wire" d={`M${x0 + 80} ${FF_Y + 18} V${busY}`} fill="none" />
            <circle className="ds-sch-dot" cx={x0 + 80} cy={FF_Y + 18} r="2.6" />
            {ripple ? (
              k < n - 1 ? (
                <path
                  className="ds-sch-wire is-clock"
                  d={`M${x0 + 72} ${FF_Y + 18} H${x0 + CELL + 4} V${FF_Y + 48} H${x0 + CELL + 14}`}
                  fill="none"
                  markerEnd={`url(#arr-${kind})`}
                />
              ) : (
                <path className="ds-sch-wire" d={`M${x0 + 72} ${FF_Y + 18} H${x0 + 80}`} fill="none" />
              )
            ) : (
              <>
                <path className="ds-sch-wire is-clock" d={`M${x0 + 6} ${clkBusY} V${FF_Y + 48} H${x0 + 14}`} fill="none" markerEnd={`url(#arr-${kind})`} />
                <circle className="ds-sch-dot is-clock" cx={x0 + 6} cy={clkBusY} r="2.6" />
                <path className="ds-sch-wire" d={`M${x0 + 72} ${FF_Y + 18} H${x0 + 80}`} fill="none" />
              </>
            )}
            {ripple ? <text className="ds-sch-pin" x={x0 + 44} y={FF_Y - 8} textAnchor="middle">T=1</text> : null}
          </g>
        );
      })}

      {/* decoder */}
      <path className="ds-sch-wire" d={`M${X0 + 80} ${busY} H${decX}`} fill="none" markerEnd={`url(#arr-${kind})`} />
      <g className={`ds-sch-dec${bad ? " is-bad" : ""}`}>
        <rect className="ds-sch-box" x={decX} y={busY - 22} width="64" height="44" rx="8" />
        <text className="ds-sch-name" x={decX + 32} y={busY - 2} textAnchor="middle">
          DEC
        </text>
        <text className="ds-sch-sub" x={decX + 32} y={busY + 14} textAnchor="middle">
          {`count = ${decode}`}
        </text>
      </g>
      
    </svg>
  );
}

/** Ripple and synchronous counters side by side, driven by the slow-motion cursor. */
export function CounterSchematic({ seq, analysis, cursor }) {
  const pulse = Math.max(0.6, seq.ff.tcq_ns * 0.9);
  const rip = stateAt(analysis?.ripple?.waveforms, seq.bits, cursor, pulse);
  const syn = stateAt(analysis?.sync?.waveforms, seq.bits, cursor, pulse);
  return (
    <div className="ds-counter-sch">
      <figure className="ds-counter-sch-cell">
        <figcaption>Ripple: each stage clocked by the previous Q</figcaption>
        <CounterSvg kind="ripple" bits={seq.bits} decode={seq.decode} active={rip.active} values={rip.values} bad={(analysis?.ripple?.glitches || []).length > 0} title="Ripple" sub="" />
      </figure>
      <figure className="ds-counter-sch-cell">
        <figcaption>Synchronous: one clock, AND chain on T</figcaption>
        <CounterSvg kind="sync" bits={seq.bits} decode={seq.decode} active={syn.active} values={syn.values} bad={(analysis?.sync?.glitches || []).length > 0} title="Synchronous" sub="" />
      </figure>
    </div>
  );
}
