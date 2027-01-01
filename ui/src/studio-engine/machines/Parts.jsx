import { useId, useRef, useState } from "react";
import { parseValue } from "../../units/paramFields.js";
import { useSize } from "./Curve.jsx";
import { LIMITS, at, fix, settle, trim } from "./motor.js";

/** A value you can type. It is used when you press Enter or leave the box; a wrong one says what is allowed and changes nothing. */
export function Typed({ label, value, unit, min, max, digits = 1, even, onSet, className = "" }) {
  const id = useId();
  const [draft, setDraft] = useState(null);
  const v = draft === null ? null : parseValue(draft.replace(",", "."));
  const wrong = draft !== null && (v === null || v < min || v > max || (even && v % 2 !== 0));
  const commit = () => { if (draft !== null && !wrong) onSet(v); setDraft(null); };
  return (
    <span className={`mx-typed ${className}`}>
      <input id={id} type="text" inputMode="decimal" autoComplete="off" aria-label={`${label}${unit ? `, ${unit}` : ""}`} value={draft ?? trim(value, digits)} aria-invalid={wrong || undefined} aria-describedby={wrong ? `${id}-e` : undefined}
        onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setDraft(null); }} />
      {unit ? <i aria-hidden="true">{unit}</i> : null}
      {wrong ? <small id={`${id}-e`} role="alert">{even && v !== null && v >= min && v <= max ? "Poles come in pairs: 2, 4, 6 and so on." : `Use a number from ${trim(min, 3)} to ${trim(max, 3)}.`}</small> : null}
    </span>
  );
}

const FIELDS = [["v_line_v", "Line voltage, V"], ["r1_ohm", "R1 stator resistance, Ω"], ["x1_ohm", "X1 stator leakage, Ω"], ["xm_ohm", "Xm magnetising, Ω"], ["r2_ohm", "R2 rotor resistance, Ω"], ["x2_ohm", "X2 rotor leakage, Ω"], ["f_rated_hz", "Rated frequency, Hz"], ["poles", "Poles"]];

const zig = (l, dx, dy) => Array.from({ length: 6 }, (_, i) => { const s = i % 2 ? 11 : -11; return `l${dx * (l / 12) + dy * s} ${dy * (l / 12) + dx * s}l${dx * (l / 12) - dy * s} ${dy * (l / 12) - dx * s}`; }).join("");
const coil = (l, dx, dy) => `a${l / 8} ${l / 8} 0 0 1 ${(dx * l) / 4} ${(dy * l) / 4}`.repeat(4);

/** One phase of the motor as a circuit, and its values to type. */
export function Circuit({ motor, c, slip, onSet }) {
  const box = useRef(null);
  const [w, height] = useSize(box);
  const small = w < 600, top = small ? 64 : 76, low = height - 20, x0 = small ? 24 : 40, xr = w - (small ? 84 : 170), mid = x0 + (xr - x0) * 0.63, l = small ? 46 : 92;
  const a = x0 + (mid - x0) * 0.28, b = x0 + (mid - x0) * 0.72, r = (mid + xr) / 2, h = (top + low) / 2;
  const ohm = (v) => `${trim(v, 2)}${small ? "" : " Ω"}`;
  const over = (x, name, short, v) => <><text x={x} y={top - 24} textAnchor="middle">{small ? short : name}</text><text x={x} y={top + 36} textAnchor="middle">{ohm(v)}</text></>;
  return (
    <>
      <div className="mx-circuit">
        <svg ref={box} role="img" aria-label="Equivalent circuit for one phase: supply, stator resistance and leakage, magnetising branch, rotor leakage, and rotor resistance divided by slip">
          {w ? (
            <>
              <path d={`M${x0} ${h - 24}V${top}H${a - l / 2}${zig(l, 1, 0)}H${b - l / 2}${coil(l, 1, 0)}H${r - l / 2}${coil(l, 1, 0)}H${xr}V${h - l / 2}M${x0} ${h + 24}V${low}H${xr}V${h + l / 2}M${mid} ${top}V${h - l / 2}${coil(l, 0, 1)}V${low}M${x0 - 11} ${h}q5.5 -12 11 0t11 0`} />
              <circle cx={x0} cy={h} r="24" />
              <path className="is-load" d={`M${xr} ${h - l / 2}${zig(l, 0, 1)}`} />
              {over(a, "R1 stator resistance", "R1", c.r1)}{over(b, "X1 stator leakage", "X1", c.x1)}{over(r, "X2 rotor leakage", "X2", c.x2)}
              <text x={x0 + 32} y={h + 6}>{Math.round(c.v / Math.sqrt(3))} V</text>
              <text x={mid + l / 8 + 10} y={h - 5}>{small ? "Xm" : "Xm magnetising"}</text><text x={mid + l / 8 + 10} y={h + 18}>{ohm(c.xm)}</text>
              <text className="is-load" x={xr + 22} y={h - 5}>{small ? "R2 / s" : "R2 / slip"}</text>
              <text className="is-load" x={xr + 22} y={h + 18}>{Math.abs(slip) < 1e-4 ? "no end" : `${Number((c.r2 / slip).toPrecision(4))} Ω`.replace("-", "−")}</text>
            </>
          ) : null}
        </svg>
      </div>
      <div className="mx-fields">
        {FIELDS.map(([key, name]) => (
          <div key={key}><span aria-hidden="true">{name}</span>
            <Typed className="is-field" label={name} value={motor[key]} min={LIMITS[key][0]} max={LIMITS[key][1]} digits={4} even={key === "poles"} onSet={(v) => onSet(key === "f_rated_hz" ? { f_rated_hz: v, f_hz: v } : { [key]: v })} />
          </div>
        ))}
      </div>
    </>
  );
}

/** Does a number from the lab fit this motor and load? It is compared with the maths, within the accuracy the student's own meter states. */
export function LabNumber({ d, load }) {
  const id = useId();
  const box = useRef(null);
  const [w] = useSize(box);
  const [kind, setKind] = useState("speed");
  const [text, setText] = useState("");
  const [accuracy, setAccuracy] = useState("1");
  const speed = kind === "speed", unit = speed ? "turns a minute" : "A";
  const q = settle(d.c, load), calc = q && (speed ? q.rpm : q.current);
  const read = (t) => { const v = parseValue(t.replace(",", ".")); return v !== null && v >= 0 ? v : null; };
  const mine = read(text), acc = read(accuracy);
  const pick = (k) => { setKind(k); setText(""); };

  const ready = q && mine !== null && acc !== null;
  const off = ready ? mine - calc : 0, room = ready ? (mine * acc) / 100 : 0, fits = Math.abs(off) <= room;
  const half = q ? Math.max(Math.abs(off) * 1.25, room * 1.6, calc * 0.02) : 1;
  const x = (v) => w / 2 + ((v - calc) / half) * (w / 2 - 60), inside = (v, edge) => Math.min(w - edge, Math.max(edge, x(v)));
  const exact = q && calc.toFixed(speed ? 0 : 1);

  let why = "";
  if (ready && !fits && speed) {
    const s = 1 - mine / d.ns;
    why = s <= 0 ? `This motor cannot reach ${Math.round(d.ns)} turns a minute while it lifts. Check the supply frequency or the reading.`
      : s > d.peak.slip ? "That speed is left of the peak, where the motor cannot stay. Check the reading, or the number of poles."
        : `What would fit: a load of ${trim(at(d.c, s).torque)} N·m${load > 0 ? `, or a rotor resistance of ${((d.c.r2 * s) / q.slip).toFixed(2)} Ω instead of ${trim(d.c.r2, 3)}` : ""}.`;
  } else if (ready && !fits) {
    const idle = at(d.c, 0).current, most = at(d.c, Math.min(1, d.peak.slip)).current;
    let lo = 0, hi = Math.min(1, d.peak.slip);
    for (let i = 0; i < 50; i += 1) { const m = (lo + hi) / 2; if (at(d.c, m).current < mine) lo = m; else hi = m; }
    why = mine < idle ? `Even with no load this motor takes ${idle.toFixed(1)} A. Check that you read the line current.`
      : mine > most ? `Past ${most.toFixed(1)} A this motor stalls, so it could not keep turning. Check the meter range.`
        : `What would fit: a load of ${trim(at(d.c, lo).torque)} N·m.`;
  }
  return (
    <div className="mx-two">
      <div className="mx-col">
        <div className="mx-seg is-ink" role="group" aria-label="What you measured">
          <button type="button" aria-pressed={speed} onClick={() => pick("speed")}>I measured speed</button><button type="button" aria-pressed={!speed} onClick={() => pick("current")}>I measured current</button>
        </div>
        <p className="mx-ask">
          <label htmlFor={`${id}-m`}>With {trim(load, 2)} N·m on the rope, my motor {speed ? "turned at" : "took"}</label> <span className="mx-nb"><input id={`${id}-m`} type="text" inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} /> {unit}.</span>{" "}
          <label htmlFor={`${id}-a`}>My meter is good to</label> <span className="mx-nb">± <input id={`${id}-a`} className="is-small" type="text" inputMode="decimal" autoComplete="off" value={accuracy} aria-invalid={acc === null || undefined} onChange={(e) => setAccuracy(e.target.value)} /> %.</span>
        </p>
        <p className="mx-quiet">Type the accuracy printed on your meter. 1% is only a starting value.</p>
      </div>
      <div className="mx-col">
        <svg ref={box} className="mx-strip" aria-hidden="true">
          {q && w ? (
            <>
              <path className="rail" d={`M0 54H${w}`} />
              {room ? <path className="room" d={`M${inside(mine - room, 0)} 54H${inside(mine + room, 0)}`} /> : null}
              <path className="maths" d={`M${x(calc)} 30V78`} /><text x={inside(calc, 70)} y="18" textAnchor="middle">The maths, {exact}</text>
              {mine !== null ? <><circle cx={x(ready ? mine : calc)} cy="54" r="13" opacity={ready ? 1 : 0} />{ready ? <text x={inside(mine, 70)} y="102" textAnchor="middle">Yours, {trim(mine, 2)}</text> : null}</> : null}
            </>
          ) : null}
        </svg>
        <div className="mx-verdict" aria-live="polite">
          {!q ? <p>This load stalls the motor. Hang something lighter, then compare.</p>
            : !ready ? <p>{text.trim() && mine === null ? `Type a number, such as ${exact}.` : acc === null ? "Type the accuracy of your meter, such as 1." : "Type what your meter showed."}</p>
              : (
                <>
                  <strong>{fits ? "It fits." : "It does not fit."}</strong>
                  <p>{Math.abs(off) < 0.05 ? "Yours is the same as the maths" : `Yours is ${fix(Math.abs(off), Math.abs(off) < 10 ? 1 : 0)} ${unit} ${off > 0 ? "above" : "below"} the maths${calc ? `, which is ${((100 * Math.abs(off)) / calc).toFixed(1)}%` : ""}`}. At ±{trim(acc, 2)}% your meter can be out by {room.toFixed(1)}.</p>
                  {why ? <p>{why}</p> : null}
                </>
              )}
        </div>
      </div>
    </div>
  );
}
