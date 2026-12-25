import test from "node:test";
import assert from "node:assert/strict";
import { CAR, MOTOR, circuit, closed, drop, miss, mismatch, settle, slower, speed } from "./maths.js";

const near = (got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("the step response obeys its own differential equation, at any damping", () => {
  const h = 1e-4;
  for (const s of [CAR, circuit(0.4), circuit(2 * Math.sqrt(6)), circuit(9)]) for (const t of [0.05, 0.3, 0.9]) {
    const [a, x, c] = [settle(s, t - h), settle(s, t), settle(s, t + h)];
    near((s.m * (c - 2 * x + a)) / (h * h) + (s.b * (c - a)) / (2 * h) + s.k * x, s.k, s.k * 1e-4);
  }
});

test("mass is to L as damping is to R as stiffness is to 1/C", () => {
  near(mismatch(1.5), 0, 1e-9);
  assert.ok(mismatch(1.2) > 0.03 && mismatch(0.5) > 0.2);
});

test("pendulum periods against the published table: 1.0174 at 30 degrees, 1.1803 at 90", () => {
  near(slower(30), 1.0174, 1e-4);
  near(slower(90), 1.1803, 1e-4);
  near(slower(1), 1, 1e-4);
});


test("after one time constant the motor is at 63.2% of its final speed", () => near(speed(25, 0.4, 0.4) / 300, 0.63212, 1e-5));

test("feedback: T = G / (1 + GH)", () => {
  near(closed(100), 50, 1e-9);
  near(closed(1e6), 100, 0.02);
  near(drop(1e4), 100 * (1 - 98.0392 / 99.0099), 1e-3);
});

test("each goal starts unmet and can be met", () => {
  const same = (r) => mismatch(r) < 0.02;
  assert.ok(!same(0.4) && same(1.5) && !same(1.8));
  const most = (d) => slower(d) <= 1.01 && d >= 20;
  assert.ok(!most(80) && most(22) && !most(25));
  const fits = (k, t) => miss(k, t) < 8;
  assert.ok(!fits(15, 1) && fits(MOTOR.gain, MOTOR.tau) && !fits(25, 0.6) && !fits(22, 0.4));
  assert.ok(drop(100) > 1 && drop(1000) > 1 && drop(10000) < 1);
});
