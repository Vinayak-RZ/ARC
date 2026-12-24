import test from "node:test";
import assert from "node:assert/strict";
import { NOISE, dots, fit, groups, miss, perceptron, truth, wrong } from "./maths.js";

const near = (got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("a degree 3 fit recovers a cubic exactly", () => {
  const f = (x) => 2 - x + 0.5 * x ** 3;
  const g = fit(dots(9, 1).map(([x]) => [x, f(x)]), 3);
  for (const x of [-1, -0.3, 0.8]) near(g(x), f(x), 1e-10);
});

test("the straight-line fit matches the textbook formula", () => {
  const d = dots(12, 4);
  const mean = (k) => d.reduce((s, p) => s + p[k], 0) / d.length;
  const slope = d.reduce((s, [x, y]) => s + (x - mean(0)) * (y - mean(1)), 0) / d.reduce((s, [x]) => s + (x - mean(0)) ** 2, 0);
  near(fit(d, 1)(0.5), mean(1) + slope * (0.5 - mean(0)), 1e-10);
});

test("degree 11 passes through all 12 dots", () => {
  const d = dots(12, 4);
  assert.ok(miss(fit(d, 11), d) < 1e-6);
});

test("the perceptron ends with nothing wrong, and each fix uses a dot that was wrong", () => {
  const data = groups();
  const lines = perceptron(data);
  assert.equal(wrong(lines.at(-1).w, data), 0);
  assert.ok(wrong(lines[0].w, data) > 3);
  lines.slice(1).forEach(({ on }, i) => { const [x, y, s] = data[on]; const { w } = lines[i]; assert.ok(s * (w[0] * x + w[1] * y + w[2]) <= 0); });
});

test("more dots bring a wiggly curve back to the truth", () => {
  const fresh = dots(400, 99);
  const errs = [12, 40, 200].map((n) => miss(fit(dots(n, 4), 9), fresh));
  assert.ok(errs[0] > 1.5 * errs[1] && errs[2] < 1.1 * miss(truth, fresh), errs.join());
  near(miss(truth, fresh), NOISE, 0.03);
});
