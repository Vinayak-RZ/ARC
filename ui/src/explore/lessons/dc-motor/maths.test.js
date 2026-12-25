import test from "node:test";
import assert from "node:assert/strict";
import { MOTOR, RPM, start, steady } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("power balances: what it takes is what it turns plus what it heats", () => {
  for (const o of [{}, { field: 0.6 }, { volts: 110 }, { extra: 2 }]) for (const t of [10, 40, 60]) {
    const s = steady(t, o);
    near(s.taken, s.watts + s.heat, 1e-9);
    near(s.watts, (t * s.rpm) / RPM, 1e-9);
  }
});

test("a weaker field turns faster with a light load, and draws more current for the same torque", () => {
  assert.ok(steady(20, { field: 0.7 }).rpm > steady(20).rpm);
  near(steady(20, { field: 0.5 }).amps, 2 * steady(20).amps);
});

test("starting: 550 A with no resistor, and it settles at the steady speed", () => {
  near(start(0)[0][2], MOTOR.volts / MOTOR.ra);
  near(start(0, 30, 6).at(-1)[1], steady(30).rpm, 0.01);
  near(start(0, 30, 6).at(-1)[2], steady(30).amps, 0.01);
  // energy check against a plain small-step sum of J dw/dt = k i - T
  let w = 0;
  for (let i = 0; i < 100000; i += 1) w += ((MOTOR.k * (MOTOR.volts - MOTOR.k * w)) / 2.4 - 30) / MOTOR.inertia * 1e-5;
  const at1 = start(2, 30, 1).at(-1);
  near(at1[1], w * RPM, 0.5);
});

test("each goal starts unmet and can be met", () => {
  const peak = (r) => Math.max(...start(r).map((p) => p[2]));
  const time = (r) => start(r).find((p) => p[1] >= 1000)?.[0] ?? Infinity;
  assert.ok(peak(0) > 150 && peak(1.4) <= 150 && time(1.4) < 1.2);
  assert.ok(steady(20).rpm < 2000 && steady(20, { field: 0.7 }).rpm >= 2000 && steady(20, { field: 0.7 }).amps <= 40);
});
