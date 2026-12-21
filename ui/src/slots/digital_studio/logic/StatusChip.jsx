/** Verified / Unchecked / Checking: same words and testid contract as the Control Studio chip. */
export function StatusChip({ status, testId, title }) {
  return (
    <span
      className={`cs-status-chip is-${status.toLowerCase()}`}
      role="status"
      data-testid={testId}
      title={title}
    >
      {status}
    </span>
  );
}

export function analysisStatus({ pending, analysis }) {
  if (pending) return "Checking";
  return analysis && analysis.ok && analysis.unchecked === false ? "Verified" : "Unchecked";
}

/** Tooltip naming the check behind the chip. */
export function statusTitle(status, inputCount) {
  const rows = 2 ** Math.max(0, inputCount || 0);
  if (status === "Verified") return `Event simulation settles to the truth table for all ${rows} rows`;
  if (status === "Checking") return "Re-running the event simulation and truth-table check";
  return "The event simulation could not be checked against the truth table for this circuit";
}
