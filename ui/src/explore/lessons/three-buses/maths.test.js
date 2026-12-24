import test from "node:test";
import assert from "node:assert/strict";
import { drop, exact, faultKa, flows, guesses, LIMIT, RING, size, TOWN } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("power balances at every bus, and angles round the ring add to zero", () => {
  for (const g of [0, 60, 150]) {
    const { mw } = flows(g);
    near(mw[0] + mw[1], TOWN - g);
    near(mw[0] + g, mw[2]);
    near(mw[1] + mw[2], TOWN);
    near(mw[0] * RING[0].x + mw[2] * RING[2].x - mw[1] * RING[1].x, 0);
  }
  near(flows(0).mw[0], 90); // 0.2 against 0.1 + 0.1: an even split
  near(flows(60).mw[0], 45);
});

test("with a line gone, the other path carries it all", () => {
  const { mw } = flows(60, TOWN, 1);
  near(mw[1], 0);
  near(mw[2], TOWN);
});

test("guessing again and again lands on the exact voltage", () => {
  const v = exact();
  near(size(guesses(60).at(-1)), v, 1e-9);
  // check the answer in the circuit itself: S = V conj(I), I = (1 - V) / jx
  const [vr, vi] = guesses(60).at(-1);
  const [ir, ii] = [-vi / 0.2, -(1 - vr) / 0.2];
  near(vr * ir + vi * ii, 1, 1e-9);
  near(vi * ir - vr * ii, 0.4, 1e-9);
});

test("fault current: 20 MVA at 10 percent on 11 kV is 10.5 kA each", () => {
  near(faultKa(1), 10.4973, 1e-3);
  near(faultKa(3), 3 * faultKa(1));
  near(faultKa(3, 10), 1.5 * faultKa(1));
});

test("each goal starts unmet and can be met", () => {
  const worst = (g, out) => Math.max(...flows(g, TOWN, out).mw.map(Math.abs));
  assert.ok(worst(0) <= LIMIT, "the lazy start is inside the limits");
  assert.ok(worst(100) > LIMIT);
  const err = (k) => Math.abs(size(guesses(k).at(-1)) - exact());
  assert.ok(err(0) > 0.0005 && err(12) < 0.0005);
  assert.ok(faultKa(3) > 25 && faultKa(3, 4) < 25 && drop(4) < 10);
});
