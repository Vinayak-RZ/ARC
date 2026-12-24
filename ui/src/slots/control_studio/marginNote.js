const WORD = { stable: "stable", marginal: "on the edge of stability", unstable: "unstable" };

/** One line above the plots: is the loop stable, and how far off does it settle. */
export function marginNote(margins) {
  const { routh, error_constants: errors } = margins || {};
  const verdict = routh ? WORD[routh.stability] || (routh.stable ? "stable" : "unstable") : "";
  const ess = errors?.ess_step;
  return [verdict && `Closed loop ${verdict}`, Number.isFinite(ess) && `step error ${ess === 0 ? "0" : Number(ess).toPrecision(3)}`].filter(Boolean).join(", ");
}
