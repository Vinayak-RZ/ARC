import test from "node:test";
import assert from "node:assert/strict";
import { PUSH, answer, averaged, heard, humLeft, loudest, raw, slid } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);
const sum = (f, a, b, n = 40000) => { let s = 0; for (let i = 0; i < n; i += 1) s += f(a + ((i + 0.5) * (b - a)) / n); return (s * (b - a)) / n; };

test("the loudest moment is the last clap", () => {
  for (const g of [0.2, 1, 2]) near(heard(g, 2 * g), loudest(g));
});

test("the sliding overlap gives the output, greatest when the push ends", () => {
  for (const t of [0.5, 1.3, 2, 3.4]) near(sum((q) => slid(t, q), 0, Math.min(t, PUSH)), answer(t), 1e-6);
  for (const t of [1.8, 2.2]) assert.ok(answer(t) < answer(2));
});

test("averaging: what is left of the hum, and none over a whole cycle", () => {
  for (const ms of [7, 13, 30]) near(averaged(ms, 55), sum(raw, 55 - ms, 55) / ms, 1e-6);
  near(humLeft(20), 0);
  near(humLeft(40), 0);
  near(humLeft(10), 2 / Math.PI);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(loudest(2) < 2 && loudest(0.4) >= 2);
  assert.ok(Math.abs(0.6 - PUSH) > 0.1);
  assert.ok(humLeft(13) > 0.02 && humLeft(20) < 0.02);
});
