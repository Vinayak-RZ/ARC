import test from "node:test";
import assert from "node:assert/strict";
import { farEnd, lost, wireAmps } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("losses are 3 I^2 R, and doubling the voltage cuts them to a quarter", () => {
  const L = { mw: 100, ohms: 10 };
  for (const kv of [33, 132, 400]) near(lost(L, kv), (3 * wireAmps(100, kv) ** 2 * 10) / 1e6, 1e-9);
  near(lost(L, 132), 5.739, 1e-3);
  near(lost(L, 100) / lost(L, 200), 4);
});

test("the far end matches a direct phasor solution, V = E - jX I with I = Y V", () => {
  for (const [g, b] of [[0.5, 0], [2, 0], [1.6, 0.8], [0.1, 0.8]]) {
    const { volts, power } = farEnd({ x: 0.5, g, b });
    // V (1 + jX(g + jb)) = 1: rebuild the sending voltage from V taken as real.
    const [ir, ii] = [g * volts, b * volts];
    near(Math.hypot(volts - 0.5 * ii, 0.5 * ir), 1);
    near(power, volts * ir);
  }
});

test("the most it can deliver is E^2 / 2X, at 71 percent voltage", () => {
  const best = Math.max(...Array.from({ length: 6001 }, (_, i) => farEnd({ x: 0.5, g: i / 1000 }).power));
  near(best, 1, 1e-6);
  near(farEnd({ x: 0.5, g: 2 }).volts, Math.SQRT1_2);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(lost({ mw: 100, ohms: 10 }, 66) > 3 && lost({ mw: 100, ohms: 10 }, 220) < 3);
  assert.ok(farEnd({ x: 0.5, g: 0.5 }).power < 0.995 && farEnd({ x: 0.5, g: 2 }).power > 0.995);
  const v = (b, g = 1.6) => farEnd({ x: 0.5, g, b }).volts;
  assert.ok(v(0) < 0.95 && Math.abs(v(0.8) - 1) < 0.05);
  assert.ok(v(0.8, 0.1) > 1.5, "the same capacitor is far too much at night");
});
