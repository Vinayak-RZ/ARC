import test from "node:test";
import assert from "node:assert/strict";
import { DIRECT, MESH, STAR, empty, filled, forget, ringLines, three, ybus } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("diagonal: every line that ends there. Off the diagonal: minus the line between the two", () => {
  assert.deepEqual(three(5), [[7, -5, -2], [-5, 8, -3], [-2, -3, 5]]);
  for (const row of three(4)) near(row.reduce((a, b) => a + b, 0), 0); // equal voltages everywhere, so no current
});

test("each town in the ring has four numbers in its row, so 4n in all", () => {
  for (const n of [6, 20, 40]) assert.equal(filled(n), 4 * n);
  assert.equal(ringLines(20).length, 30);
  near(empty(40), 0.9);
});

test("forgetting the junction is the star to mesh formula", () => {
  const total = STAR.reduce((a, b) => a + b, 0);
  near(DIRECT, (STAR[0] * STAR[1]) / total);
  near(-MESH[1][2], (STAR[1] * STAR[2]) / total);
  // and against solving the circuit: A at 1 V, B and C at 0, junction voltage by the node method
  const v = STAR[0] / total;
  near(-MESH[1][0], STAR[1] * v);
  near(forget(ybus(3, [[0, 2, 2], [1, 2, 2]]), 2)[0][0], 1); // two equal lines in series are half as strong
});

test("each goal starts unmet and can be met", () => {
  assert.ok(three(2)[1][1] !== 9 && three(6)[1][1] === 9);
  assert.ok(empty(8) < 0.9 && empty(38) < 0.9 && empty(40) >= 0.9 - 1e-12);
  assert.ok(Math.abs(4 - DIRECT) > 0.05 && Math.abs(1.5 - DIRECT) < 0.05);
});
