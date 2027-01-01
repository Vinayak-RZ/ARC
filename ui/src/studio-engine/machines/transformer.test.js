import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LOADS, START, at, connected, inside, question, sentTransformer, share, top } from "./transformer.js";

const reference = JSON.parse(readFileSync(new URL("./transformer.reference.json", import.meta.url), "utf8"));
const near = (got, want, what, rel = 1e-6) => assert.ok(Math.abs(got - want) <= Math.max(1e-6, Math.abs(want) * rel), `${what}: ${got} is not ${want}`);

test("every number agrees with Arc's Python model, from nothing connected to overload", () => {
  for (const { set, want } of reference.cases) {
    const { load_frac = 1, ...rest } = set, t = { ...START, ...rest }, a = at(t, load_frac), c = inside(t), name = JSON.stringify(set);
    for (const [key, got] of Object.entries({ p_in_w: a.taken, p_out_w: a.given, iron_w: a.iron, copper_w: a.copper, efficiency_pct: a.efficiency, best_load_pct: 100 * a.best, r0_ohm: c.r0, x0_ohm: c.x0, req_ohm: c.req, xeq_ohm: c.xeq })) near(got, want[key], `${name} ${key}`);
  }
});

test("it opens fully loaded, as the small study always did", () => {
  assert.equal(connected(START), 10);
  assert.deepEqual(question(START), { kind: "transformer", kva: 10, v_lv: 230, v_hv: 2300, oc_v: 230, oc_i: 2, oc_p: 200, sc_v: 120, sc_i: 4, sc_p: 300, pf: 0.8, load_frac: 1 });
  assert.equal(share({ ...START, on: LOADS.map((l) => l.id) }), 1.5);
});

test("nothing beats the load where both losses are equal", () => {
  const best = at(START, at(START).best);
  near(best.copper, best.iron, "the two losses");
  for (let x = 0.05; x <= 1.5; x += 0.05) assert.ok(at(START, x).efficiency <= best.efficiency);
  assert.equal(at(START, 0).lost, 200); // the iron never rests
});

test("test readings cannot be more than volts times amps", () => {
  assert.deepEqual(top(START), { oc_p: 460, sc_p: 480 });
});

test("a transformer sent from another page opens with its own values", () => {
  const t = sentTransformer({ kind: "transformer", kva: "25", load_frac: 0.5, pf: 1, v_hv: 11000 });
  assert.deepEqual([t.kva, t.v_hv, t.pf, share(t), t.on], [25, 11000, 1, 0.5, []]);
  assert.deepEqual(sentTransformer({}), START);
});
