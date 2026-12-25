import test from "node:test";
import assert from "node:assert/strict";
import { ARMS, BOX, boxVolts, loaded, outside, point, twin } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("the box looks like 8 V behind 1 kilohm, whatever it feeds", () => {
  const t = outside();
  near(t.volts, 8);
  near(t.ohms, 1);
  near(t.ohms, BOX.r3 + (BOX.r1 * BOX.r2) / (BOX.r1 + BOX.r2)); // the textbook way: batteries replaced by wire
  for (const i of [0, 1, 3, 8]) near(boxVolts(i), twin(t.volts, t.ohms, i));
});

test("the load gets most when it equals the inside resistance, and then only half is used", () => {
  const best = loaded(1).load;
  near(best, 16);
  for (const r of [0.1, 0.5, 0.9, 1.1, 2, 5]) assert.ok(loaded(r).load < best);
  near(loaded(1).share, 0.5);
  near(loaded(3).load + loaded(3).lost, 8 * loaded(3).milliamps);
});

test("two batteries: the currents at the point balance, and the shares add up", () => {
  for (const [a, b] of [[6, 12], [6, -12], [-3, 7]]) {
    const { fromA, fromB, both } = point(a, b);
    near(fromA + fromB, both);
    near((a - both) / ARMS.a + (b - both) / ARMS.b, both / ARMS.down);
  }
  near(point(6, -12).both, 0);
});
