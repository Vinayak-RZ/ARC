import { useState } from "react";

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

export function StudioInspector({ selected, blockIssues, onPatch, onComment, notes, floating = false }) {
  const [comment, setComment] = useState("");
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
  const blockNotes = (notes || []).filter((n) => n.block_id === selected.id);

  return (
    <aside className={`studio-inspector${floating ? " studio-inspector-float" : ""}`}>
      <div className="studio-inspector-id">
        <h3>{selected.data?.label || t}</h3>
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
      {t === "sum" ? (
        <Field label="Signs" value={p.signs ?? "+-"} onChange={(v) => onPatch({ signs: v })} error={issues[0]?.message} />
      ) : null}
      </div>
      <div className="studio-comments">
        {blockNotes.map((n) => (
          <p key={n.id} className="studio-comment">
            <span className={`studio-author-badge is-${n.author}`}>{n.author}</span> {n.text}
          </p>
        ))}
        <div className="studio-comments-row">
          <input
            type="text"
            aria-label="Pin comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Ask or explain at this block"
          />
          <button
            type="button"
            className="cs-btn cs-btn-secondary"
            onClick={() => {
              onComment(comment);
              setComment("");
            }}
          >
            Pin
          </button>
        </div>
      </div>
    </aside>
  );
}
