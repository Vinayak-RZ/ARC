import test from "node:test";
import assert from "node:assert/strict";
import { plainReason, readAnswer, ringing, secondWay, valueAt } from "./live.js";

const T = Array.from({ length: 401 }, (_, k) => k * 0.05); // 0 to 20 ms
const rows = (f) => T.map((t) => [t, f(t)]);
const part = (id, type, value) => ({ id, type, refdes: id.toUpperCase(), value });
const wires = (...ends) => ends.map(([from, to], k) => ({ id: `e${k + 1}`, from, to }));

// 10 V into 1 kΩ and 1 µF, by the textbook.
const RC = {
  nodes: [part("vin", "source_v", 10), part("r1", "resistor", 1000), part("c1", "capacitor", 1e-6), part("j1", "junction"), part("g", "ground")],
  edges: wires(["vin.n1", "r1.n1"], ["r1.n2", "c1.n1"], ["c1.n2", "j1.e"], ["vin.n2", "j1.w"], ["j1.s", "g.n1"]),
};
const i = (t) => 0.01 * Math.exp(-t);
const rcReply = {
  cir: "* arc.circuit.v1\n* Vin is V1\nVin 1 0 PULSE(0 10.0 0 1n 1n 1e9)\nR1 1 2 1000\nC1 2 0 1e-06\n.end\n",
  sim: { vectors: { "v(1)": rows(() => 10), "v(2)": rows((t) => 10 - 1000 * i(t)), "vin#branch": rows((t) => -i(t)) } },
};
const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.max(1e-9, Math.abs(b)), `${a} is not ${b}`);

test("the current in every wire follows from the reply, with its direction", () => {
  const a = readAnswer(rcReply, RC);
  for (const t of [0.5, 1, 3]) {
    near(valueAt(a, a.parts.c1.i, t), i(t)); // by Kirchhoff, as no reply lists it
    near(valueAt(a, a.parts.vin.i, t), -i(t));
    near(valueAt(a, a.wires.e1.i, t), i(t));
    near(valueAt(a, a.wires.e3.i, t), i(t)); // from the capacitor to the dot
    near(valueAt(a, a.wires.e4.i, t), -i(t)); // drawn from the source, so it runs against the wire
    near(valueAt(a, a.wires.e5.i, t) + 1, 1); // nothing flows into the ground symbol
  }
  // The same capacitor current a second way, from C dv/dt.
  const slope = (valueAt(a, a.parts.c1.v, 1.05) - valueAt(a, a.parts.c1.v, 0.95)) / 0.0001;
  near(1e-6 * slope, i(1), 5e-3);
});

test("wires know their voltage, and a settled circuit with no current does not carry on", () => {
  const a = readAnswer(rcReply, RC);
  assert.deepEqual([a.wires.e1.net, a.wires.e2.net, a.wires.e3.net, a.wires.e5.net], [1, 2, 0, 0]);
  assert.equal(a.steady, false);
  assert.ok(a.settled && a.end > 4 && a.end < 8, `${a.end}`);
});

test("charge, and so the dots, only move while current flows", () => {
  const { wires: w } = readAnswer(rcReply, RC);
  near(w.e2.q.at(-1), 0.01, 5e-3); // 10 µC, in ampere milliseconds
  near(w.e2.q.at(-1) - w.e2.q[300] + 1, 1, 1e-5);
});

test("two wires side by side have no known share, and nothing else is lost", () => {
  const twice = { ...RC, edges: [...RC.edges, { id: "e9", from: "r1.n2", to: "c1.n1" }] };
  const a = readAnswer(rcReply, twice);
  assert.equal(a.wires.e2.i, null);
  assert.equal(a.wires.e9.loop, true);
  near(valueAt(a, a.wires.e1.i, 1), i(1));
});

test("a reply without currents, or for another drawing, gives no answer", () => {
  assert.equal(readAnswer({ cir: rcReply.cir, sim: {} }, RC), null);
  assert.equal(readAnswer({ traces: [] }, RC), null);
  assert.equal(readAnswer(rcReply, { nodes: RC.nodes.slice(1), edges: [] }), null);
  assert.equal(readAnswer(null, RC), null);
});

test("two grounds are one place", () => {
  const split = {
    nodes: [...RC.nodes.filter((n) => n.type !== "junction"), part("g2", "ground")],
    edges: wires(["vin.n1", "r1.n1"], ["r1.n2", "c1.n1"], ["c1.n2", "g.n1"], ["vin.n2", "g2.n1"]),
  };
  const a = readAnswer(rcReply, split);
  near(valueAt(a, a.wires.e3.i, 1), i(1));
  near(valueAt(a, a.wires.e4.i, 1), -i(1));
});

test("a steady current carries on, and the currents at a fork add up", () => {
  const graph = {
    nodes: [part("v1", "source_v", 10), part("r1", "resistor", 1000), part("r2", "resistor", 2000), part("r3", "resistor", 2000), part("g", "ground")],
    edges: wires(["v1.n1", "r1.n1"], ["r1.n2", "r2.n1"], ["r1.n2", "r3.n1"], ["r2.n2", "g.n1"], ["r3.n2", "g.n1"], ["v1.n2", "g.n1"]),
  };
  const a = readAnswer({
    cir: "V1 1 0 PULSE(0 10 0 1n 1n 1e9)\nR1 1 2 1000\nR2 2 0 2000\nR3 2 0 2000\n.end",
    sim: { vectors: { "v(1)": rows(() => 10), "v(2)": rows(() => 5), "v1#branch": rows(() => -0.005) } },
  }, graph);
  assert.equal(a.steady, true);
  near(valueAt(a, a.wires.e1.i, 9), 0.005);
  near(valueAt(a, a.wires.e2.i, 9), 0.0025);
  near(valueAt(a, a.wires.e6.i, 9), -0.005);
});

test("ringing is measured from the wave, and a curve that only climbs has none", () => {
  const a = readAnswer(rcReply, RC);
  assert.equal(ringing(a, a.parts.c1.v), null);
  const wave = Float64Array.from(a.times, (t) => 10 - 10 * Math.exp(-t / 5) * Math.cos(2 * Math.PI * 0.44 * t));
  const r = ringing(a, wave);
  near(r.hz, 440, 0.01);
  assert.ok(r.peak > 15);
});

test("the second way to a series RLC peak is the textbook formula", () => {
  const reply = { measurements: { zeta: 0.5, vc_peak_v: 11.6304 }, problem: { v_step: 10 } };
  near(secondWay(reply).formula, 11.6303);
  assert.equal(secondWay(reply).agrees, true);
  assert.equal(secondWay({ ...reply, measurements: { zeta: 0.5, vc_peak_v: 12 } }).agrees, false);
  assert.equal(secondWay(rcReply), null);
});

test("the route's reasons are put in plain words", () => {
  const graph = { nodes: [{ id: "r1", refdes: "R7" }] };
  assert.equal(plainReason("dangling port r1.n2; dangling port c1.n1", graph), "R7 has a loose end. Wire it up.");
  assert.match(plainReason("missing ground", graph), /no ground/);
  assert.equal(plainReason("simulate failed", graph), "simulate failed.");
});
