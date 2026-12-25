import test from "node:test";
import assert from "node:assert/strict";
import { LOAD, add, angle, arrow, corrected, height, neutral, size } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("adding arrows is the same as adding their waves", () => {
  const [a, b] = [arrow(3, 0), arrow(2, 70)];
  for (const t of [0, 0.13, 0.5, 0.81]) {
    near(height(a, t), 3 * Math.sin(2 * Math.PI * t));
    near(height(b, t), 2 * Math.sin(2 * Math.PI * t + (70 * Math.PI) / 180));
    near(height(add(a, b), t), height(a, t) + height(b, t));
  }
  near(size(add(arrow(3, 0), arrow(4, 90))), 5);
  near(angle(arrow(2, -30)), -30);
});

test("power factor: 2 kW with 2 kvar is 0.707 at 12.3 A, and 120 microfarads fixes it to 8.7 A", () => {
  const before = corrected(LOAD, 0);
  near(before.pf, Math.SQRT1_2);
  near(before.amps, 12.298, 1e-3);
  const c = 2000 / (230 ** 2 * 2 * Math.PI * 50) * 1e6;
  near(c, 120.35, 0.01);
  near(corrected(LOAD, c).pf, 1);
  near(corrected(LOAD, c).amps, 8.6957, 1e-3);
  assert.ok(corrected(LOAD, 200).q < 0, "too much capacitor makes it lead");
});

test("equal loads return nothing; the neutral matches the textbook formula otherwise", () => {
  near(size(neutral(10, 10, 10)), 0);
  for (const [a, b, c] of [[10, 10, 2], [10, 10, 18], [5, 9, 13]]) near(size(neutral(a, b, c)), Math.sqrt(a * a + b * b + c * c - a * b - b * c - c * a));
});

test("balanced three-phase power does not pulse", () => {
  const total = (t) => [0, -120, 120].reduce((s, d) => s + height(arrow(1, d), t) ** 2, 0);
  for (const t of [0, 0.1, 0.37]) near(total(t), 1.5);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(size(add(arrow(3, 0), arrow(3, 40))) > 0.3 && size(add(arrow(3, 0), arrow(3, 180))) < 0.3);
  assert.ok(corrected(LOAD, 0).pf < 0.95 && corrected(LOAD, 100).pf >= 0.95);
  assert.ok(size(neutral(10, 10, 2)) > 0.5 && size(neutral(10, 10, 10)) < 0.5);
});
