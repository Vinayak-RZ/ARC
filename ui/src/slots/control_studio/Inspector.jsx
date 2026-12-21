import { HelpButton } from "../../components/HelpButton.jsx";
import { blockHelp } from "./help.js";

function Field({ label, type = "text", value, onChange, error }) {
  return (
    <label className={`studio-field${error ? " has-error" : ""}`}>
      <span>{label}</span>
      <input
        type={type}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        step={type === "number" ? "any" : undefined}
      />
      {error ? <span className="field-error">{error}</span> : null}
    </label>
  );
}

export function StudioInspector({ selected, blockIssues, onPatch, floating = false }) {
  if (!selected) {
    if (floating) return null;
    return (
      <aside className="studio-inspector">
        <h3>Inspector</h3>
        <p className="cs-margins-hint">Select a block on the canvas to edit its parameters.</p>
      </aside>
    );
  }
  const t = selected.data?.blockType;
  const p = selected.data?.params || {};
  const issues = blockIssues[selected.id] || [];
  const help = blockHelp(t);

  return (
    <aside className={`studio-inspector${floating ? " studio-inspector-float" : ""}`}>
      <div className="studio-inspector-id">
        <div className="cs-help-row">
          <h3>{selected.data?.label || t}</h3>
          {help ? <HelpButton topic={help} label={help.params ? "What do these mean?" : "What does this mean?"} testId="help-block" /> : null}
        </div>
        <p className="cs-margins-hint">{t}</p>
      </div>
      <div className="studio-inspector-fields">
      {t === "pid" ? (
        <>
          <Field
            label="Kp"
            type="number"
            value={p.kp ?? ""}
            onChange={(v) => onPatch({ kp: Number(v) })}
            error={issues.find((i) => i.code === "pid_kp")?.message}
          />
          <Field label="Ki" type="number" value={p.ki ?? ""} onChange={(v) => onPatch({ ki: Number(v) })} />
          <Field label="Kd" type="number" value={p.kd ?? ""} onChange={(v) => onPatch({ kd: Number(v) })} />
        </>
      ) : null}
      {t === "gain" || t === "plant_first_order" ? (
        <Field label="k" type="number" value={p.k ?? ""} onChange={(v) => onPatch({ k: Number(v) })} error={issues[0]?.message} />
      ) : null}
      {t === "transfer_function" ? (
        <Field label="Transfer function" value={p.tf ?? ""} onChange={(v) => onPatch({ tf: v })} error={issues[0]?.message} />
      ) : null}
      {t === "lead" || t === "lead_lag" ? (
        <>
          <Field label="alpha" type="number" value={p.alpha ?? ""} onChange={(v) => onPatch({ alpha: Number(v) })} />
          <Field label="tau" type="number" value={p.tau ?? ""} onChange={(v) => onPatch({ tau: Number(v) })} />
        </>
      ) : null}
      {t === "lag" || t === "lead_lag" ? (
        <>
          <Field label="beta" type="number" value={p.beta ?? ""} onChange={(v) => onPatch({ beta: Number(v) })} />
          {t === "lag" ? (
            <Field label="tau" type="number" value={p.tau ?? ""} onChange={(v) => onPatch({ tau: Number(v) })} />
          ) : (
            <Field label="tau lag" type="number" value={p.tau_lag ?? ""} onChange={(v) => onPatch({ tau_lag: Number(v) })} />
          )}
        </>
      ) : null}
      {t === "plant_first_order" ? (
        <Field label="tau" type="number" value={p.tau ?? ""} onChange={(v) => onPatch({ tau: Number(v) })} />
      ) : null}
      {t === "plant_dc_motor"
        ? ["J", "b", "K", "R", "L"].map((name) => (
            <Field key={name} label={name} type="number" value={p[name] ?? ""} onChange={(v) => onPatch({ [name]: Number(v) })} />
          ))
        : null}
      {t === "saturation" ? (
        <>
          <Field label="upper" type="number" value={p.upper ?? ""} onChange={(v) => onPatch({ upper: Number(v) })} />
          <Field label="lower" type="number" value={p.lower ?? ""} onChange={(v) => onPatch({ lower: Number(v) })} />
        </>
      ) : null}
      {t === "delay" ? (
        <Field label="delay (s)" type="number" value={p.tau_s ?? ""} onChange={(v) => onPatch({ tau_s: Number(v) })} />
      ) : null}
      {t === "sum" ? (
        <Field label="Signs" value={p.signs ?? "+-"} onChange={(v) => onPatch({ signs: v })} error={issues[0]?.message} />
      ) : null}
      </div>
    </aside>
  );
}
