import assert from "node:assert/strict";
import { test } from "node:test";
import { BROKEN, LOAD_NM, R_MAX, SYNC_RAD_S, lineCurrents, rpm, say, starts, startTorque, step, torque } from "./model.js";

const FIXED = { fuses: [true, true, true], delta: true, rExt: 8 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const run = (set, w = 0, seconds = 20) => {
  for (let i = 0; i < seconds * 200; i++) w = step(w, set, 0.005);
  return w;
};

// From engines/solvers/machines.induction_torque_slip(400*sqrt(3), 50, 4, 3, 5, 2.5 + rExt, 5, 130, s).
test("torque matches Arc's Python solver", () => {
  near(startTorque({ ...FIXED, rExt: 0 }), 56.449558050225114);
  near(startTorque(FIXED), 108.56564927678315);
  near(torque({ ...FIXED, rExt: 0 }, 0.05), 49.11358985219892);
  near(startTorque({ ...FIXED, delta: false }), 36.18854975892773);
});

test("it starts only when all three faults are fixed", () => {
  assert.equal(starts(BROKEN), false);
  assert.equal(starts(FIXED), true);
  for (const undone of [{ fuses: [true, false, true] }, { delta: false }, { rExt: 0 }]) {
    assert.equal(starts({ ...FIXED, ...undone }), false, JSON.stringify(undone));
  }
  for (let r = 0; r <= R_MAX; r++) assert.equal(starts({ ...FIXED, delta: false, rExt: r }), false);
  assert.equal(starts({ ...FIXED, rExt: R_MAX }), false);
});

test("a dead line shows on its own ammeter and gives no torque", () => {
  const amps = lineCurrents(BROKEN);
  assert.equal(amps[1], 0);
  assert.ok(amps[0] > 0 && amps[0] === amps[2]);
  assert.equal(startTorque({ ...FIXED, fuses: BROKEN.fuses }), 0);
});

test("the hoist runs up, speeds up with the resistor out, and stalls when the links go back", () => {
  assert.equal(run(BROKEN), 0);
  const slow = run(FIXED);
  assert.ok(torque(FIXED, 1 - slow / SYNC_RAD_S) - LOAD_NM < 0.1);
  const fast = run({ ...FIXED, rExt: 0 }, slow);
  assert.ok(rpm(fast) > 1250 && fast > slow, `${rpm(slow)} then ${rpm(fast)}`);
  assert.equal(run({ ...FIXED, delta: false }, fast), 0);
});

test("the sentence changes with the fault in front of you", () => {
  assert.match(say(BROKEN, 0), /missing/);
  assert.match(say({ ...FIXED, rExt: 23 }, 0), /starting to move/);
  assert.match(say({ ...BROKEN, fuses: [true, true, true] }, 0), /nameplate/);
  assert.match(say({ ...FIXED, rExt: 0 }, 0), /starting resistor/);
  assert.match(say({ ...FIXED, rExt: 35 }, 0), /Too much/);
});
