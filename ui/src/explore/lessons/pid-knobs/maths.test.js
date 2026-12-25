import test from "node:test";
import assert from "node:assert/strict";
import { judge, kiLimit, run } from "./maths.js";

const near = (got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("P alone leaves 1 / (1 + Kp), and overshoots as the damping says", () => {
  for (const kp of [1, 4, 9]) near(judge(run({ kp }).temp).left, 1 / (1 + kp), 2e-3);
  // s^2 + 2.5 s + 1 + Kp at Kp = 9: zeta = 2.5 / (2 sqrt 10); overshoot is a share of the final value, 0.9.
  const z = 2.5 / (2 * Math.sqrt(10));
  near(1 + judge(run({ kp: 9 }).temp).over, 0.9 * (1 + Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z))), 0.01);
});

test("I removes what is left, until the Routh limit where it swings for ever", () => {
  near(judge(run({ kp: 3, ki: 1 }, 40).temp).left, 0, 1e-3);
  assert.equal(kiLimit(3), 10);
  const swing = (ki) => { const t = run({ kp: 3, ki }, 40).temp; const of = (a, b) => Math.max(...t.filter((p) => p[0] >= a && p[0] < b).map((p) => Math.abs(p[1] - 1))); return of(30, 40) / of(10, 20); };
  assert.ok(swing(8) < 1 && swing(12) > 1);
});

test("D cuts the overshoot, and passes the noise on to the heater", () => {
  const [a, b] = [run({ kp: 12, ki: 6, kd: 0, shake: 0.01 }), run({ kp: 12, ki: 6, kd: 2, shake: 0.01 })];
  assert.ok(judge(b.temp).over < judge(a.temp).over / 2);
  assert.ok(b.jitter > 3 * a.jitter);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(judge(run({ kp: 2 }).temp).left > 0.1 && judge(run({ kp: 10 }).temp).left < 0.1);
  const i = (ki) => judge(run({ kp: 3, ki }).temp);
  assert.ok(i(0).left > 0.01 && i(1.2).left < 0.01 && i(1.2).over < 0.1);
  const d = (kd) => { const r = run({ kp: 12, ki: 6, kd, shake: 0.01 }); return judge(r.temp).over < 0.2 && r.jitter < 0.9; };
  assert.deepEqual([d(0), d(2), d(6)], [false, true, false]);
});
