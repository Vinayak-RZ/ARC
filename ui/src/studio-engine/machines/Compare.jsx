import { useId, useRef, useState } from "react";
import { parseValue } from "../../units/paramFields.js";
import { useSize } from "./kit.jsx";
import { fix, trim } from "./numbers.js";

/**
 * Does a number from the lab fit the machine as it stands now? It is compared with the maths, within the accuracy the student's own meter states.
 * `asks`: what can be measured, each { id, button, lead, unit, digits, calc, why(mine) }. `why` says what would fit. `none` is said when there is nothing to compare with.
 */
export function Compare({ asks, none }) {
  const id = useId();
  const box = useRef(null);
  const [w] = useSize(box);
  const [kind, setKind] = useState(asks[0].id);
  const [text, setText] = useState("");
  const [accuracy, setAccuracy] = useState("1");
  const { lead, unit, digits, calc, why } = asks.find((a) => a.id === kind), q = calc !== null;
  const read = (t) => { const v = parseValue(t.replace(",", ".")); return v !== null && v >= 0 ? v : null; };
  const mine = read(text), acc = read(accuracy);
  const pick = (k) => { setKind(k); setText(""); };

  const ready = q && mine !== null && acc !== null;
  const off = ready ? mine - calc : 0, room = ready ? (mine * acc) / 100 : 0, fits = Math.abs(off) <= room;
  const half = q ? Math.max(Math.abs(off) * 1.25, room * 1.6, calc * 0.02, 1e-9) : 1;
  const x = (v) => w / 2 + ((v - calc) / half) * (w / 2 - 60), inside = (v, edge) => Math.min(w - edge, Math.max(edge, x(v)));
  const exact = q && calc.toFixed(digits), hint = ready && !fits ? why(mine) : "";
  return (
    <div className="mx-two">
      <div className="mx-col">
        <div className="mx-seg is-ink" role="group" aria-label="What you measured">
          {asks.map((a) => <button key={a.id} type="button" aria-pressed={a.id === kind} onClick={() => pick(a.id)}>{a.button}</button>)}
        </div>
        <p className="mx-ask">
          <label htmlFor={`${id}-m`}>{lead}</label> <span className="mx-nb"><input id={`${id}-m`} type="text" inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} /> {unit}.</span>{" "}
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
          {!q ? <p>{none}</p>
            : !ready ? <p>{text.trim() && mine === null ? `Type a number, such as ${exact}.` : acc === null ? "Type the accuracy of your meter, such as 1." : "Type what your meter showed."}</p>
              : (
                <>
                  <strong>{fits ? "It fits." : "It does not fit."}</strong>
                  <p>{Math.abs(off) < 0.05 ? "Yours is the same as the maths" : `Yours is ${fix(Math.abs(off), Math.abs(off) < 10 ? 1 : 0)} ${unit} ${off > 0 ? "above" : "below"} the maths${calc ? `, which is ${((100 * Math.abs(off)) / calc).toFixed(1)}%` : ""}`}. At ±{trim(acc, 2)}% your meter can be out by {room.toFixed(1)}.</p>
                  {hint ? <p>{hint}</p> : null}
                </>
              )}
        </div>
      </div>
    </div>
  );
}
