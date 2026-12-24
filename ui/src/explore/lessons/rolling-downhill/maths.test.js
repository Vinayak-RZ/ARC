import test from "node:test";
import assert from "node:assert/strict";
import { RIDGE, arrives, bowl, descend, hills, valley } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);
const size = (p) => Math.hypot(...p);

test("the slopes match the losses", () => {
  const h = 1e-6;
  for (const f of [bowl, hills]) for (const w of [-2.5, -0.4, 1, 3.3]) near(f.slope(w), (f.loss(w + h) - f.loss(w - h)) / (2 * h), 1e-6);
  const v = valley(1, 12);
  near(v.slope([2, 3])[1], (v.loss([2, 3 + h]) - v.loss([2, 3 - h])) / (2 * h), 1e-5);
});

test("on a bowl each step multiplies the distance by 1 - rate", () => {
  const p = descend(bowl.slope, -2, 0.3, 5);
  p.forEach((w, k) => near(w - 3, -5 * 0.7 ** k));
  near(descend(bowl.slope, -2, 1, 1)[1], 3);
  assert.ok(Math.abs(descend(bowl.slope, -2, 2.1, 12).at(-1) - 3) > 5, "past 2 it runs away");
});

test("in a narrow valley no single step size is good, and rescaling fixes it", () => {
  const steps = (a, b, r) => arrives(descend(valley(a, b).slope, [4, 1], r, 10), 0.05, size);
  for (let r = 0.005; r <= 0.2; r += 0.005) assert.equal(steps(1, 12, r), null);
  assert.equal(steps(12, 12, 0.03) !== null, true);
  // Best possible factor per step is (k - 1) / (k + 1), at rate 2 / (a + b).
  near(size(descend(valley(1, 12).slope, [1, 1], 2 / 13, 10).at(-1)) / Math.SQRT2, (11 / 13) ** 10, 1e-9);
});

test("the ridge splits the starts between the two dips", () => {
  near(hills.slope(RIDGE), 0, 1e-9);
  assert.ok(descend(hills.slope, RIDGE - 0.1, 0.3, 80).at(-1) < -2);
  assert.ok(descend(hills.slope, RIDGE + 0.1, 0.3, 80).at(-1) > 1.5);
  assert.ok(hills.loss(-2.1) < hills.loss(1.8));
});

test("the bowl goal starts unmet and can be met", () => {
  const at = (rate) => arrives(descend(bowl.slope, -2, rate, 12), 0.05, bowl.far);
  assert.equal(at(0.1), null);
  assert.deepEqual([at(0.6), at(1), at(1.4), at(2.1)], [4, 1, 4, null]);
});
