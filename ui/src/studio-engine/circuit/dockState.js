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
