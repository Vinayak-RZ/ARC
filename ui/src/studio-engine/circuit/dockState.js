/** What the results dock says about a run: which simulator, whether it failed, whether it is still current. */

/** The parts of a drawing that change the answer. Moving or rotating a part does not. */
export function electricalSignature(graph) {
  return JSON.stringify([
    (graph?.nodes || []).map((n) => [n.id, n.type, n.refdes, n.value]),
    (graph?.edges || []).map((e) => [e.from, e.to]),
  ]);
}

/** The simulator that produced a saved lab result. "circuit_graph_sim" is Arc's compile step, not a simulator. */
export function engineOf(result) {
  const name = result?.simulator?.backend || result?.tool || result?.engine || "";
  return name === "circuit_graph_sim" ? "" : name;
}

export function measurementBasis(engine) {
  return engine ? `${engine} transient` : "simulator not recorded";
}

/** A failed /simulate reply as { message, needsSimulator }. */
export function simulateFailure(body) {
  if (body?.skipped) {
    return {
      message: "Arc could not run this circuit because it did not find ngspice, the free program that simulates circuits, on this computer.",
      needsSimulator: true,
    };
  }
  return { message: body?.error || "The simulation did not finish. Run it again.", needsSimulator: false };
}

export function dockStatus({ busy, error, notice, sim, stale }) {
  if (busy) return { text: "Simulating…", tone: "is-busy" };
  if (notice) return { text: notice, tone: "is-warn" };
  if (error) return { text: error.needsSimulator ? "ngspice not found" : "Simulation did not run", tone: "is-err" };
  if (!sim?.ok) return { text: "Not simulated", tone: "" };
  if (stale) return { text: "Out of date. The circuit changed, so run it again.", tone: "is-warn" };
  return { text: sim.engine ? `Simulated with ${sim.engine}` : "Simulation complete", tone: "is-ok" };
}

const shown = (n, digits = 3) => (Number.isFinite(n) ? n.toFixed(digits) : "—");

/** The measured rows of a run, named after the voltage that was actually read. */
export function measuredRows(sim) {
  const m = sim?.measurements || {};
  const num = (v) => (v === null || v === undefined ? NaN : Number(v));
  const finalV = num(m.final_v);
  const settleMs = num(m.settling_2pct_ms);
  const overshoot = num(m.overshoot_pct);
  return [
    { key: "vc_peak", label: `${m.probe_label || "V(c)"}, peak`, value: `${shown(num(m.vc_peak_v ?? sim?.result?.Vc_peak_V))} V`, testId: "measured-vc-peak" },
    { key: "t_peak", label: "Time at peak", value: `${shown(num(m.t_peak_ms))} ms`, testId: "measured-t-peak" },
    { key: "final", label: "Final value", value: Number.isFinite(finalV) ? `${shown(finalV)} V` : "not settled in this run" },
    settleMs > 0 ? { key: "settle", label: "Settling time (2%)", value: `≈ ${shown(settleMs, 2)} ms` } : null,
    Number.isFinite(overshoot) ? { key: "os", label: "Overshoot", value: `${shown(overshoot, 2)} %` } : null,
  ].filter(Boolean);
}

/** Do the hand answer and this simulation agree, for the circuit as it is now? */
export function agreesWithHand(v) {
  if (!v || v.mismatch || v.needs_review || v.stale || v.sim_skipped) return false;
  return v.matched === true || (v.status === "agrees" && v.verdict_current !== false);
}
