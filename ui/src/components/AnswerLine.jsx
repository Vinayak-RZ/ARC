import { CheckCircle2, AlertCircle, AlertTriangle } from "lucide-react";

/** Display-type answer: quantity with muted unit (tabular nums). */

export function AnswerLine({ parts, checked }) {
  const { name, value, unit } = parts;
  const sub = String(name).toLowerCase() === "vout" || String(name).toLowerCase().includes("vout");
  return (
    <p className={`answer-line${checked ? "" : ""}`}>
      {sub ? (
        <>
          V<sub>out</sub>
        </>
      ) : (
        <span className="answer-name">{name}</span>
      )}
      <span className="answer-eq"> = </span>
      <span className="answer-num tabular-nums">{value}</span>
      {unit ? <span className="answer-unit"> {unit}</span> : null}
    </p>
  );
}

export function VerificationStrip({
  checked,
  unchecked,
  modifiedAt,
  stale,
  note,
  needsReview,
  reviewNote,
  derivedStale,
}) {
  if (derivedStale) {
    return (
      <div className="verification-strip verification-stale" role="status">
        <AlertTriangle size={16} strokeWidth={1.5} className="verification-icon" aria-hidden="true" />
        <span className="status-tag">Out of date</span>
        <span className="verification-body">
          Agent derivation does not match the lab graph. Re-derive or restore the agent circuit.
        </span>
      </div>
    );
  }
  if (needsReview) {
    return (
      <div className="verification-strip verification-review" role="status">
        <AlertTriangle size={16} strokeWidth={1.5} className="verification-icon" aria-hidden="true" />
        <span className="status-tag needs-review-tag">Needs review</span>
        <span className="verification-body">
          {reviewNote || "Derived and simulated values disagree beyond tolerance."}
        </span>
      </div>
    );
  }
  if (stale && checked && !unchecked) {
    return (
      <div className="verification-strip verification-stale" role="status">
        <AlertTriangle size={16} strokeWidth={1.5} className="verification-icon" aria-hidden="true" />
        <span className="verification-body">
          This answer is for the old values. Run with your new ones to see the change.
        </span>
      </div>
    );
  }
  if (unchecked) {
    return (
      <div className="verification-strip verification-warn" role="status">
        <AlertCircle size={16} strokeWidth={1.5} className="verification-icon" aria-hidden="true" />
        <span className="status-tag">Unchecked</span>
        <span>Add a simulation or numeric check before you trust this value.</span>
      </div>
    );
  }
  if (!checked) return null;
  return (
    <div className="verification-strip verification-ok" role="status">
      <CheckCircle2 size={16} strokeWidth={1.5} className="verification-icon" aria-hidden="true" />
      <span className="checked-tag status-tag">Verified</span>
      <span className="verification-body">
        {note || "Numeric check passed."} Checked {relativeTimeShort(modifiedAt)}.
      </span>
      <button type="button" className="verification-link">
        View engine output
      </button>
    </div>
  );
}

function relativeTimeShort(tsSec) {
  const s = Number(tsSec || 0);
  if (!s) return "just now";
  const delta = Date.now() / 1000 - s;
  if (delta < 3600) return `${Math.max(1, Math.floor(delta / 60) || 1)} min ago`;
  return "recently";
}
