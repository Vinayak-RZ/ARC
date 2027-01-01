import { useRef } from "react";
import { Compare } from "./Compare.jsx";
import { Typed, useSize } from "./kit.jsx";
import { LIMITS, at, settle, trim } from "./motor.js";
import { coil, zig } from "./toolkit.js";

const FIELDS = [["v_line_v", "Line voltage, V"], ["r1_ohm", "R1 stator resistance, Ω"], ["x1_ohm", "X1 stator leakage, Ω"], ["xm_ohm", "Xm magnetising, Ω"], ["r2_ohm", "R2 rotor resistance, Ω"], ["x2_ohm", "X2 rotor leakage, Ω"], ["f_rated_hz", "Rated frequency, Hz"], ["poles", "Poles"]];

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

/** What a student measured on this motor, beside the maths. */
export function LabNumber({ d, load }) {
  const q = settle(d.c, load), lead = `With ${trim(load, 2)} N·m on the rope, my motor`;
  const speed = (mine) => {
    const s = 1 - mine / d.ns;
    return s <= 0 ? `This motor cannot reach ${Math.round(d.ns)} turns a minute while it lifts. Check the supply frequency or the reading.`
      : s > d.peak.slip ? "That speed is left of the peak, where the motor cannot stay. Check the reading, or the number of poles."
        : `What would fit: a load of ${trim(at(d.c, s).torque)} N·m${load > 0 ? `, or a rotor resistance of ${((d.c.r2 * s) / q.slip).toFixed(2)} Ω instead of ${trim(d.c.r2, 3)}` : ""}.`;
  };
  const current = (mine) => {
    const idle = at(d.c, 0).current, most = at(d.c, Math.min(1, d.peak.slip)).current;
    let lo = 0, hi = Math.min(1, d.peak.slip);
    for (let i = 0; i < 50; i += 1) { const m = (lo + hi) / 2; if (at(d.c, m).current < mine) lo = m; else hi = m; }
    return mine < idle ? `Even with no load this motor takes ${idle.toFixed(1)} A. Check that you read the line current.`
      : mine > most ? `Past ${most.toFixed(1)} A this motor stalls, so it could not keep turning. Check the meter range.`
        : `What would fit: a load of ${trim(at(d.c, lo).torque)} N·m.`;
  };
  return <Compare none="This load stalls the motor. Hang something lighter, then compare." asks={[
    { id: "speed", button: "I measured speed", lead: `${lead} turned at`, unit: "turns a minute", digits: 0, calc: q && q.rpm, why: speed },
    { id: "current", button: "I measured current", lead: `${lead} took`, unit: "A", digits: 1, calc: q && q.current, why: current },
  ]} />;
}
