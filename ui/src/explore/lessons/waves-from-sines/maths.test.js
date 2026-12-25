import test from "node:test";
import assert from "node:assert/strict";
import { distortion, filtered, harmonic, lowpass, neededFor, partial, powerShare, wave } from "./maths.js";

const near = (got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("the harmonic sizes match direct integration of each wave", () => {
  for (const kind of ["square", "triangle", "saw"]) {
    for (const n of [1, 2, 3, 5, 6]) {
      let s = 0;
      const N = 20000;
      for (let i = 0; i < N; i += 1) { const t = (i + 0.5) / N; s += wave[kind](t) * Math.sin(2 * Math.PI * n * t); }
      near(harmonic[kind](n), (2 * s) / N, 1e-6);
    }
  }
});

test("the sum approaches the wave away from its jumps", () => {
  for (const kind of ["square", "triangle", "saw"]) for (const t of [0.1, 0.3, 0.8]) near(partial(kind, 2001, t), wave[kind](t), 2e-3);
});

test("Gibbs: the overshoot stays near 9 percent of the jump however many terms are used", () => {
  for (const n of [21, 201]) {
    const peak = Math.max(...Array.from({ length: 4000 }, (_, i) => partial("square", n, i / 40000)));
    near((peak - 1) / 2, 0.0895, 0.002);
  }
});

test("power: the fundamental of a square wave carries 8/pi^2, or 81 percent", () => {
  near(powerShare("square", 1), 8 / Math.PI ** 2, 1e-12);
  near(powerShare("triangle", 1), 0.98553, 1e-4); // 96/pi^4
  assert.deepEqual([neededFor("triangle", 0.95), neededFor("square", 0.95), neededFor("saw", 0.95)], [1, 9, 12]);
});

test("filter: the unfiltered square has 48.3 percent distortion, and the output matches the RC response", () => {
  near(distortion(1e6), 0.4834, 2e-3);
  // Steady state of an RC filter driven by ±1: just before the rising edge the output is -tanh(T/4RC), RC = 1/(2 pi fc).
  const fc = 0.5;
  near(filtered(fc, 1, { count: 20001, stages: 1 }), -Math.tanh((2 * Math.PI * fc) / 4), 1e-3);
  near(lowpass(1, 1, 1), Math.SQRT1_2, 1e-12);
  near(lowpass(1, 1), 0.5, 1e-12);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(powerShare("square", 1) < 0.95 && powerShare("square", 9) >= 0.95);
  assert.ok(distortion(6) > 0.25 && distortion(1.1) < 0.08);
});
