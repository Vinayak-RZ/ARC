import test from "node:test";
import assert from "node:assert/strict";
import { column, flips, highestGain, roots, step } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("the roots are roots", () => {
  for (const [a, k] of [[2, 1], [2, 6], [2, 12], [6, 15]]) {
    const z = roots(a, k);
    near(z.reduce((s, r) => s + r[0], 0), -a, 1e-9);
    for (const [x, y] of z) {
      const re = x ** 3 - 3 * x * y * y + a * (x * x - y * y) + 3 * x + k;
      const im = 3 * x * x * y - y ** 3 + 2 * a * x * y + 3 * y;
      near(re, 0, 1e-8); near(im, 0, 1e-8);
    }
  }
});

test("sign changes in the first column count the roots on the right", () => {
  for (let a = 0.5; a < 7; a += 0.7) for (let k = 0.5; k < 25; k += 1.3) if (Math.abs(highestGain(a) - k) > 1e-6) assert.equal(flips(column(a, k)), roots(a, k).filter((r) => r[0] > 1e-9).length, `a ${a}, k ${k}`);
});

test("at the highest gain it swings for ever at the root of b", () => {
  const pair = roots(2, highestGain(2)).filter((r) => Math.abs(r[1]) > 0.1);
  for (const [re, im] of pair) { near(re, 0, 1e-9); near(Math.abs(im), Math.sqrt(3), 1e-9); }
  near(step(2, 1.5, 40).at(-1)[1], 1, 1e-4);
});

test("each goal starts unmet and can be met", () => {
  assert.equal(flips(column(2, 2)), 0);
  assert.equal(flips(column(2, 8)), 2);
  assert.ok(flips(column(2, 15)) > 0 && flips(column(5.5, 15)) === 0);
});
