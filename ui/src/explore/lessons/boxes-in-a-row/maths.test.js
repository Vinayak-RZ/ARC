import test from "node:test";
import assert from "node:assert/strict";
import { FOREVER, TRAP, box, chain, ladder, pair, share, through, zeroAt } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("one box halves; two equal ones give a fifth, not a quarter", () => {
  near(share(box(1, 1)), 0.5);
  near(share(pair(1)), 0.2); // by hand: 1 k in parallel with 2 k is 2/3 k, so 2/5, then half
  near(share(pair(1e9)), 0.25, 1e-6);
});

test("the matrices of passive boxes have determinant 1", () => {
  const [a, b, c, d] = pair(3);
  near(a * d - b * c, 1);
  assert.deepEqual(chain([1, 0, 0, 1], box(2, 5)), box(2, 5));
});

test("a ladder of 1s gives ratios of Fibonacci numbers, and the golden ratio in the end", () => {
  near(ladder(1), 2);
  near(ladder(2), 5 / 3);
  near(ladder(3), 13 / 8);
  near(ladder(30), FOREVER);
});

test("the trap sits at 1 / (2 pi root LC), where only the coil's wire is left", () => {
  near(zeroAt(1.0132), 50, 0.01);
  near(through(1.0132, 50), TRAP.wire / (TRAP.r + TRAP.wire), 1e-3);
  assert.ok(through(1.0132, 5) > 0.98 && through(1.0132, 500) > 0.98);
});

test("each goal starts unmet and can be met", () => {
  const kept = (k) => share(pair(k)) >= 0.24;
  assert.ok(!kept(1) && kept(12) && kept(20));
  const enough = (n) => Math.abs(ladder(n) / FOREVER - 1) < 0.01;
  assert.ok(!enough(1) && !enough(2) && enough(3));
  const quiet = (uf) => through(uf, 50) < 0.05;
  assert.ok(!quiet(2) && quiet(1.01) && quiet(1.02) && !quiet(0.9));
});
