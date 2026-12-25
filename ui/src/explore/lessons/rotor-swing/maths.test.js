import test from "node:test";
import assert from "node:assert/strict";
import { angleAt, areas, critical, criticalBySwing, deg, rad, startAngle, swing } from "./maths.js";
import { BUY, GRIP, LINE, SWING, range } from "./cases.js";

const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: got ${got}, want ${want}`);

// Expected values: EEC-301 worked examples, recomputed in Python (SciPy quadrature for the areas, adaptive integration for the swing).
test("terminal fault: H 4, 0.9 of rating, peak 1.8, 50 Hz", () => {
  const c = critical({ H: 4, Pm: 0.9, Pmax: 1.8 });
  near(deg(c.angle), 79.562, 0.001, "critical angle");
  near(c.time, 0.22125, 0.00001, "critical time");
});

test("60 Hz station that loses a circuit", () => {
  const c = critical({ H: 3.5, Pm: 0.9, Pmax: (1.163 * 0.9) / 0.7752, Ppost: (1.163 * 0.9) / 0.95, f: 60 });
  near(deg(c.angle), 52.225, 0.001, "critical angle");
  near(c.time, 0.08664, 0.00001, "critical time");
});

test("one of two lines lost: reactance 0.5 becomes 0.7", () => {
  const c = critical({ H: 4, Pm: 0.9, Pmax: 1.8, Ppost: (1.8 * 5) / 7 });
  near(deg(c.angle), 54.853, 0.001, "critical angle");
  near(c.time, 0.15667, 0.00001, "critical time");
});

test("the simulation finds the same last moment without using the areas", () => {
  for (const m of [SWING, LINE, { H: 8, Pm: 0.8, Pmax: 1.8 }, { H: 3, Pm: 1.4, Pmax: 1.8 }]) near(criticalBySwing(m), critical(m).time, 0.0005, JSON.stringify(m));
});

test("the simulated peak is where the areas balance", () => {
  for (const t of [0.05, 0.1, 0.2]) near(swing(SWING, t).peak, deg(areas(SWING, t).peak), 0.05, `peak at ${t}`);
  // Cleared below the new resting angle, the rotor still speeds up for a moment.
  const a = areas(LINE, 0.05);
  assert.ok(a.turn > a.clear);
  near(swing(LINE, 0.05).peak, deg(a.peak), 0.05, "peak after losing a line");
  assert.equal(areas(SWING, 0.23).peak, null);
});

test("while the fault lasts the angle is an exact parabola", () => {
  near(deg(angleAt(SWING, 0.172)), 59.96, 0.01, "60 degrees at 0.172 s");
  near(swing(SWING, 0.2, { tEnd: 0.2 }).points.at(-1)[1], deg(angleAt(SWING, 0.2)), 1e-6, "simulated");
});

test("every goal can be reached and is not met at the start", () => {
  const check = (name, step) => {
    assert.equal(step.done(step.start), false, `${name} starts done`);
    const keys = Object.keys(step.controls);
    const combos = keys.reduce((all, k) => all.flatMap((s) => range(step.controls[k]).map((v) => ({ ...s, [k]: v }))), [{}]);
    const hits = combos.filter((s) => step.done(s));
    assert.ok(hits.length > 0, `${name} cannot be reached`);
    return hits;
  };
  check("grip", GRIP);
  assert.deepEqual(check("swing", SWING).map((s) => s.clear), [0.22]);
  assert.ok(check("buy", BUY).every((s) => s.Pm < 0.9), "inertia alone is not enough");
  assert.deepEqual(check("line", LINE).map((s) => s.clear), [0.15]);
  assert.equal(startAngle({ Pm: 1.9, Pmax: 1.8 }), null);
  near(startAngle({ Pm: 0.9, Pmax: 1.8 }), rad(30), 1e-12, "start");
});
