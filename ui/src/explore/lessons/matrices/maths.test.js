import test from "node:test";
import assert from "node:assert/strict";
import { A, angle, arrow, crossing, det, eigen, pair, repeated, RIGHT, times, turn } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("an eigenvector is stretched and not turned", () => {
  for (const { value, deg } of eigen()) {
    near(turn(deg).by, 0);
    near(turn(deg).stretch, value);
    const [x, y] = times(A, arrow(deg));
    near(x, value * arrow(deg)[0]);
    near(y, value * arrow(deg)[1]);
  }
  const [a, b] = eigen();
  near(a.value * b.value, det(A));
  near(a.value + b.value, A[0][0] + A[1][1]);
});

test("everything between them turns towards the stronger one", () => {
  const [strong, weak] = eigen();
  for (let d = weak.deg + 1; d < strong.deg - 1; d += 1) assert.ok(turn(d).by > 0);
  for (let d = strong.deg + 1; d < weak.deg + 179; d += 1) assert.ok(turn(d).by < 0);
});

test("repeating it leads to the strong direction, by the ratio of the two eigenvalues each time", () => {
  const [strong, weak] = eigen();
  near(angle(repeated(100, 40).at(-1)), strong.deg, 1e-9);
  const off = (k) => Math.abs(angle(repeated(60, k).at(-1)) - strong.deg);
  near(off(12) / off(11), weak.value / strong.value, 1e-3);
});

test("the crossing solves both equations, and vanishes when the area does", () => {
  for (const k of [-0.4, 0, 0.6, 1.4]) times(pair(k), crossing(k)).forEach((v, i) => near(v, RIGHT[i]));
  assert.equal(crossing(0.32), null);
  near(det(pair(0.32)), 0);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(Math.abs(turn(80).by) > 1.5 && Math.abs(turn(36).by) < 1.5 && Math.abs(turn(-31).by) < 1.5);
  const [strong] = eigen();
  const off = (k) => Math.abs(angle(repeated(120, k).at(-1)) - strong.deg);
  assert.ok(off(0) > 1 && off(8) < 1);
});
