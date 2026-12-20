/** Verified / Unchecked / Checking: same words and testid contract as the Control Studio chip. */
export function StatusChip({ status, testId }) {
  return (
    <span className={`cs-status-chip is-${status.toLowerCase()}`} role="status" data-testid={testId}>
      {status}
    </span>
  );
}

export function analysisStatus({ pending, analysis }) {
  if (pending) return "Checking";
  return analysis && analysis.ok && analysis.unchecked === false ? "Verified" : "Unchecked";
}
