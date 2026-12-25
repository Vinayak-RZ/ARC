import test from "node:test";
import assert from "node:assert/strict";
import { X, angleFor, bestField, feed, limit, meet, power } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("power, current and reactive power agree with each other", () => {
  for (const [p, e] of [[0.8, 1.2], [0.5, 0.9], [1.1, 1.6]]) {
    const f = feed(p, e);
    near(f.amps ** 2, p ** 2 + f.q ** 2);
    near(power(f.deg, e), p);
  }
});

test("it holds up to 90 degrees and no further", () => {
  near(angleFor(limit(1.2), 1.2), 90);
  assert.equal(angleFor(limit(1.2) + 1e-6, 1.2), null);
  assert.equal(feed(0.8, 0.6), null);
});

test("the least current is at power factor 1", () => {
  const e = bestField(0.8);
  near(feed(0.8, e).pf, 1);
  near(feed(0.8, e).q, 0);
  for (const other of [0.8, 1, 1.4, 1.8]) assert.ok(feed(0.8, other).amps > feed(0.8, e).amps);
});

test("joining: no gap, no current", () => {
  near(meet(1, 0).amps, 0);
  near(meet(1, 180).amps, 2 / X);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(meet(0.7, 60).amps > 0.1 && meet(1, 0).amps <= 0.1);
  assert.ok(feed(0.4, 1.2) && !feed(1.6, 1.2));
  assert.ok(feed(0.8, 1.8).amps > 0.82 && feed(0.8, 1.19).amps <= 0.82);
});
