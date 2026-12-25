import test from "node:test";
import assert from "node:assert/strict";
import { MIX, alias, mixed, rebuilt, sampleTimes } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("the false wave passes through every sample of the real one", () => {
  for (const [f, fs] of [[3, 4], [3, 2.5], [7, 10], [23, 24], [25, 24]]) {
    for (const t of sampleTimes(fs, 5)) near(Math.sin(2 * Math.PI * alias(f, fs) * t), Math.sin(2 * Math.PI * f * t), 1e-8);
  }
});

test("known cases: 3 Hz at 4 samples a second looks like 1 Hz reversed; a wheel at 23 filmed at 24 goes back once a second", () => {
  near(alias(3, 4), -1);
  near(alias(23, 24), -1);
  near(alias(24, 24), 0);
  near(alias(3, 10), 3);
});

test("an 8 Hz buzz sampled 10 times a second hides at 2 Hz, and filtering afterwards does not remove it", () => {
  near(alias(MIX.buzz, MIX.fs), -2);
  for (const t of sampleTimes(MIX.fs, 2)) {
    near(rebuilt("off", t), mixed(t), 1e-9);
    near(rebuilt("after", t), mixed(t), 1e-9);
    near(rebuilt("before", t), Math.sin(2 * Math.PI * t), 1e-9);
  }
});
