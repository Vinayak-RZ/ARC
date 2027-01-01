import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LOADS, START, loadFor, question, sentGenerator, solve, total } from "./generator.js";

const reference = JSON.parse(readFileSync(new URL("./generator.reference.json", import.meta.url), "utf8"));
const near = (got, want, what, rel = 1e-6) => assert.ok(Math.abs(got - want) <= Math.max(1e-6, Math.abs(want) * rel), `${what}: ${got} is not ${want}`);
const none = { ...START, on: [] };

test("every number agrees with Arc's Python model, late, early and with nothing connected", () => {
  for (const { set, want } of reference.cases) {
    const { i = 10, pf = 0.8, pf_type = "lag", ...rest } = set, load = { p: i * pf, q: (pf_type === "lead" ? -1 : 1) * i * Math.sqrt(1 - pf * pf) };
    const g = { ...none, ...rest, own: load }, s = solve(g), name = JSON.stringify(set);
    near(s.v, want.voltage_v, `${name} voltage`);
    near(s.amps, want.current_a, `${name} current`);
    near(Math.hypot(...s.e), want.inside_v, `${name} inside`);
    near(s.regulation, want.regulation_pct, `${name} regulation`);
    near(s.angle, want.angle_deg, `${name} angle`);
    near(s.power, want.power_w, `${name} power`);
  }
});

test("it opens with 10 A at 0.8 lagging, and that gives 230 V", () => {
  near(solve(START).v, 230, "voltage");
  assert.deepEqual(question(START), { kind: "synchronous", v: 230, e: START.e, xs: 8, ra: 0.5, i: 10, pf: 0.8, pf_type: "lag" });
});

test("a fan pulls the voltage down far more than a lamp, and the capacitor pushes it up", () => {
  const by = (id) => solve({ ...none, on: [id] }).v - solve(none).v;
  assert.ok(by("fan1") < 10 * by("lamp1") && by("lamp1") < 0 && by("cap") > 50);
  near(solve(none).v, START.e, "nothing connected");
});

test("the arrow goes where the finger puts it", () => {
  for (const i of [[8, -6], [5, 0], [3, 7], [0, 4]]) {
    const s = solve({ ...none, own: loadFor(none, i) });
    near(s.i[0], i[0], "in step"); near(s.i[1], i[1], "across");
  }
  assert.equal(loadFor(none, [60, 0]), null); // more than the magnet can drive
});

test("a generator sent from another page has its own voltage at the terminals", () => {
  const g = sentGenerator({ kind: "synchronous", v: "6350", i: 500, pf: 0.9, pf_type: "lead", xs: 4, ra: 0 });
  near(solve(g).v, 6350, "voltage"); near(solve(g).amps, 500, "current");
  assert.equal(solve(g).type, "lead");
  near(solve(sentGenerator({})).v, 230, "the usual one");
  assert.equal(total(sentGenerator({ pf_type: "unity" })).q, 0);
  assert.equal(new Set(LOADS.map((l) => l.id)).size, 5);
});
