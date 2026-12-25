import test from "node:test";
import assert from "node:assert/strict";
import { amounts, area, output, product, rule, whole } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);
const sum = (f, end, n = 200000) => { let a = 0; for (let i = 0; i < n; i += 1) a += f(((i + 0.5) * end) / n); return (a * end) / n; };

test("the area is the transform, and it has no end at the pole", () => {
  for (const s of [-0.3, 0, 1, 2]) near(area(s), sum((t) => product(s, t), 90), 1e-4);
  assert.equal(area(-0.5), Infinity);
  assert.equal(area(-0.8), Infinity);
  for (const t of [0, 3, 9]) near(product(-0.5, t), 1);
});

test("the two parts add up to the transform they came from", () => {
  for (const z of [0.4, 1, 2.5, 4, 6]) for (const s of [0, 1, 3]) near(sum((t) => whole(z, t) * Math.exp(-s * t), 40), (s + z) / ((s + 1) * (s + 4)), 1e-5);
  near(amounts(1).slow, 0);
  near(amounts(4).fast, 0);
});

test("the end-value rule is right only when the pole is on the left", () => {
  for (const p of [-3, -1.5, -0.4]) near(output(p, 60), rule(p), 1e-9);
  assert.ok(output(0.4, 20) > 1000 && rule(0.4) < 0);
  // y' = p y + 1 from rest
  for (const p of [-2, 0.3]) near((output(p, 1 + 1e-6) - output(p, 1 - 1e-6)) / 2e-6, p * output(p, 1) + 1, 1e-6);
});
