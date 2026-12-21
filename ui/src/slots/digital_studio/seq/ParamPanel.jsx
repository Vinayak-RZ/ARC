import { useState } from "react";
import { HelpButton } from "../../../components/HelpButton.jsx";
import { HELP, groupHelpKey } from "../help.js";
import { Sym, SYMS } from "../../../components/rich.jsx";
import { getPath, paramGroups } from "./seqModel.js";

/** Number field that lets you type freely and commits any valid in-range value as you go. */
function NumberField({ value, min, max, step, integer, label, onChange }) {
  const [text, setText] = useState(null);
  const shown = text ?? String(+Number(value).toFixed(integer ? 0 : 3));
  const commit = (raw) => {
    const v = Number(raw);
    if (raw === "" || !Number.isFinite(v)) return false;
    onChange(Math.min(max, Math.max(min, integer ? Math.round(v) : v)));
    return true;
  };
  return (
    <input
      type="number"
      className="ds-param-num"
      aria-label={`${label} value`}
      min={min}
      max={max}
      step={step}
      value={shown}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setText(e.target.value);
        commit(e.target.value);
      }}
      onBlur={() => setText(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

/**
 * Parameter panel for the Sequential timing section: one 32px row per number, a slider and a field
 * that edit the same value. Slider drags carry a target so the server merges them into one undo step.
 */
export function ParamPanel({ seq, onParam }) {
  const groups = paramGroups(seq.kind);
  return (
    <div className="studio-palette-sections ds-fade ds-params" data-testid="seq-params">
      {groups.map(([title, params]) => (
        <section key={title} className="studio-palette-section" aria-label={title}>
          <div className="ds-param-head">
            <h4 className="studio-palette-section-label">{title}</h4>
            <HelpButton topic={HELP[groupHelpKey(seq.kind, title)]} label="What do these mean?" testId={`help-${title.split(" ")[0].toLowerCase()}`} />
          </div>
          <div className="ds-param-rows">
            {params.map((p) => {
              const value = Number(getPath(seq, p.path));
              const max = p.max === "decodeMax" ? 2 ** seq.bits - 1 : p.max;
              const lo = Math.min(p.min, value);
              const hi = Math.max(max, value);
              return (
                <div key={p.id} className="ds-param" title={p.title}>
                  <span className="ds-param-label">{SYMS[p.id] ? <Sym k={p.id} /> : p.label}</span>
                  <input
                    type="range"
                    className="ds-param-range"
                    aria-label={p.label}
                    min={lo}
                    max={hi}
                    step={p.step}
                    value={value}
                    onChange={(e) => onParam(p.path, Number(e.target.value), p.path)}
                  />
                  <NumberField
                    key={`${p.id}-${seq.kind}`}
                    value={value}
                    min={lo}
                    max={hi}
                    step={p.step}
                    integer={p.integer}
                    label={p.label}
                    onChange={(v) => onParam(p.path, v, p.path)}
                  />
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
