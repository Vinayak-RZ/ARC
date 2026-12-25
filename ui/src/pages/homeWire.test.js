import test from "node:test";
import assert from "node:assert/strict";
import { rlcEdge, rlcZeta, rlcPeak, stepResponse, settledTrail, rlcReadout } from "./homeWire.js";

test("RLC critical damping resistance matches 2*sqrt(L/C)", () => {
  // L = 10 mH, C = 1 uF => sqrt(10e-3 / 1e-6) = 100 => 200 ohm
  assert.equal(Math.round(rlcEdge(10, 1)), 200);
  assert.ok(Math.abs(rlcZeta(40, 10, 1) - 0.2) < 1e-9);
});

test("Underdamped peak matches analytical formula within 0.01 V", () => {
  const z = 0.2;
  const expected = 5 * (1 + Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z)));
  assert.ok(Math.abs(rlcPeak(40, 10, 1, true) - expected) < 0.01);
  // Switch down trough mirrors symmetrically below 0 V
  assert.ok(Math.abs(rlcPeak(40, 10, 1, false) + (expected - 5)) < 0.01);
});

test("Overdamped step response stays monotonic between 0 and 1", () => {
  const y = stepResponse(2.0, 5.0);
  assert.ok(y > 0.5 && y < 1.0);
  assert.equal(rlcPeak(400, 10, 1, true), 5);
  assert.equal(rlcPeak(400, 10, 1, false), 0);
});

test("Readout text covers both switch-up and switch-down states", () => {
  const upText = rlcReadout(400, 10, 1, true, 5);
  assert.match(upText, /Switch up/i);
  assert.match(upText, /5 V/);
  const downText = rlcReadout(400, 10, 1, false, -2.5);
  assert.match(downText, /Switch down/i);
  assert.match(downText, /0 V/);
  assert.doesNotMatch(downText, /stays at 5 V/i);
  assert.doesNotMatch(downText, /to 5 V and stays/i);
});

test("Settled trail ends at target voltage for reduced motion jump", () => {
  const up = settledTrail(40, 10, 1, true);
  assert.ok(Math.abs(up[up.length - 1] - 5) < 0.05);
  const down = settledTrail(40, 10, 1, false);
  assert.ok(Math.abs(down[down.length - 1] - 0) < 0.05);
});
