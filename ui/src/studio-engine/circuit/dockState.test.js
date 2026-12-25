import assert from "node:assert/strict";
import test from "node:test";
import { agreesWithHand, dockStatus, electricalSignature, engineOf, measuredRows, measurementBasis, simulateFailure } from "./dockState.js";

const graph = (r, x = 0) => ({
  nodes: [{ id: "r1", type: "resistor", refdes: "R1", value: r, x, rot: x ? 90 : 0 }],
  edges: [{ id: "e1", from: "r1.n1", to: "gnd.n1" }],
});

test("the dock names the simulator that ran", () => {
  assert.equal(dockStatus({ sim: { ok: true, engine: "ngspice" } }).text, "Simulated with ngspice");
  assert.equal(dockStatus({ sim: { ok: true, engine: "ltspice" } }).text, "Simulated with ltspice");
  assert.equal(measurementBasis("ltspice"), "ltspice transient");
});

test("an unrecorded simulator is not called ngspice", () => {
  assert.equal(dockStatus({ sim: { ok: true, engine: "" } }).text, "Simulation complete");
  assert.doesNotMatch(measurementBasis(""), /ngspice/);
});

test("a saved lab result names its backend, not Arc's compile step", () => {
  assert.equal(engineOf({ engine: "circuit_graph_sim", simulator: { backend: "ngspice" } }), "ngspice");
  assert.equal(engineOf({ engine: "circuit_graph_sim", tool: "xyce" }), "xyce");
  assert.equal(engineOf({ engine: "circuit_graph_sim" }), "");
});

test("a missing simulator is explained in words, other errors pass through", () => {
  const missing = simulateFailure({ ok: false, skipped: true, error: "ngspice not on PATH" });
  assert.equal(missing.needsSimulator, true);
  assert.match(missing.message, /did not find ngspice/);
  assert.doesNotMatch(missing.message, /PATH/);
  assert.deepEqual(simulateFailure({ error: "missing ground" }), { message: "missing ground", needsSimulator: false });
});

test("only an electrical edit changes the signature", () => {
  assert.equal(electricalSignature(graph(10)), electricalSignature(graph(10, 40)));
  assert.notEqual(electricalSignature(graph(10)), electricalSignature(graph(20)));
  assert.notEqual(electricalSignature(graph(10)), electricalSignature({ ...graph(10), edges: [] }));
});

test("an outdated result never reads as a finished one", () => {
  const status = dockStatus({ sim: { ok: true, engine: "ngspice" }, stale: true });
  assert.match(status.text, /^Out of date/);
  assert.equal(status.tone, "is-warn");
});

test("a circuit with no capacitor is not labelled V(c)", () => {
  const rows = measuredRows({ measurements: { probe_label: "V(2)", vc_peak_v: 5, t_peak_ms: 0, final_v: 5 } });
  assert.equal(rows[0].label, "V(2), peak");
  assert.equal(rows[0].value, "5.000 V");
});

test("a curve that has not settled gives no final value", () => {
  const rows = measuredRows({ problem: { v_step: 10 }, measurements: { vc_peak_v: 1.8, t_peak_ms: 20, final_v: null } });
  assert.equal(rows.find((r) => r.key === "final").value, "not settled in this run");
  assert.equal(rows.some((r) => r.key === "settle" || r.key === "os"), false);
});

test("Verified only when the hand answer agrees with a current simulation", () => {
  const ok = { status: "agrees", mismatch: false, needs_review: false, stale: false, sim_skipped: false, verdict_current: true };
  assert.equal(agreesWithHand(ok), true);
  for (const bad of [null, {}, { ...ok, status: "differs" }, { ...ok, mismatch: true }, { ...ok, stale: true }, { ...ok, verdict_current: false }, { ...ok, sim_skipped: true }]) assert.equal(agreesWithHand(bad), false);
});
