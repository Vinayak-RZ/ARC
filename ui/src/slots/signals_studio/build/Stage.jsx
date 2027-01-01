import { useEffect, useMemo, useRef, useState } from "react";
import { RATE, spectrum } from "./model.js";
import { player } from "./sound.js";

const peakOf = (y) => y.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
export const nice = (v) => [1, 2, 5, 10, 20, 50].find((t) => t >= v * 1.02) || Math.ceil(v);

/** The line through `span` seconds of a signal starting at sample `from`, drawn into w by h. */
export function path(y, from, span, w, h, top) {
  const count = Math.round(span * RATE);
  const points = Math.min(count, w * 2);
  let d = "";
  for (let i = 0; i <= points; i += 1) {
    const v = y[(from + Math.round((i / points) * count)) % RATE];
    d += `${i ? "L" : "M"}${((i / points) * w).toFixed(1)} ${(h / 2 - (v / top) * (h / 2 - 3)).toFixed(1)}`;
  }
  return d;
}

/** Plays the signal aloud while on. */
function Listen({ y }) {
  const [on, setOn] = useState(false);
  const voice = useRef(null);
  useEffect(() => {
    if (!on) return undefined;
    voice.current = player();
    return () => { voice.current?.close(); voice.current = null; };
  }, [on]);
  useEffect(() => { if (on) voice.current?.play(y); }, [on, y]);
  return <button type="button" className={on ? "is-on" : undefined} aria-pressed={on} onClick={() => setOn((v) => !v)}>{on ? "🔊 Listening" : "🔈 Listen"}</button>;
}

/** The chosen output, huge: the moving wave, the frequencies inside it, and the game's wave to copy. */
export function Stage({ y, from, span, name, target, shift }) {
  const lines = useMemo(() => spectrum(y), [y]);
  const wanted = useMemo(() => (target ? spectrum(target) : null), [target]);
  const top = nice(Math.max(peakOf(y), target ? peakOf(target) : 0));
  const last = Math.max(16, [lines, wanted].filter(Boolean).reduce((m, s) => Math.max(m, s.reduce((n, v, f) => (v > 0.08 ? f : n), 0)), 0));
  const upTo = Math.min(200, Math.ceil((last * 1.3) / 10) * 10);
  const tall = nice(Math.max(...lines, ...(wanted || [0])));
  const step = 300 / upTo;
  const x = (f) => 6 + f * step;
  const wide = Math.max(2, Math.min(9, step * 0.7));
  const heard = lines.map((v, f) => [v, f]).filter(([v]) => v > 0.1).slice(0, 8).map(([, f]) => `${f} Hz`).join(", ") || "none";
  return (
    <div className="sb-show">
      <figure className="sb-wave">
        <figcaption>{name} over time</figcaption>
        <svg viewBox="0 0 640 200" preserveAspectRatio="none" role="img" aria-label={`${name} against time, up to ${peakOf(y).toFixed(2)}`}>
          <path className="sb-axis" d="M0 100H640" />
          {target ? <path className="sb-target" d={path(target, (from - shift + RATE) % RATE, span, 640, 200, top)} /> : null}
          <path className="sb-big" d={path(y, from, span, 640, 200, top)} />
        </svg>
      </figure>
      <figure className="sb-bars">
        <figcaption>Frequencies inside</figcaption>
        <svg viewBox="0 0 312 200" role="img" aria-label={`${name} frequencies: ${heard}`}>
          <path className="sb-axis" d="M0 172H312" />
          {wanted?.slice(0, upTo + 1).map((v, f) => (v > 0.04 ? <rect key={f} className="sb-want" x={x(f) - wide / 2 - 2} width={wide + 4} y={172 - (v / tall) * 160} height={(v / tall) * 160} /> : null))}
          {lines.slice(0, upTo + 1).map((v, f) => (v > 0.005 ? <rect key={f} className="sb-bin" x={x(f) - wide / 2} width={wide} y={172 - (v / tall) * 160} height={(v / tall) * 160} /> : null))}
          <text x="4" y="194">0</text><text x={x(upTo / 2)} y="194" textAnchor="middle">{upTo / 2}</text><text x="308" y="194" textAnchor="end">{upTo} Hz</text>
        </svg>
      </figure>
    </div>
  );
}

export { Listen };
