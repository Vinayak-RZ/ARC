import test from "node:test";
import assert from "node:assert/strict";
import { rcCharge, resonance, rlcDrive, rlcFacts, rlcStep, settleTime } from "./maths.js";

const near = (got, want, tol = 1e-6) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);
const LC = { v: 5, l: 1, c: 100e-6 };

test("one time constant reaches 63.2 percent, three reach 95", () => {
  const p = { v: 5, r: 10e3, c: 100e-6 };
  near(rcCharge(p, 1) / 5, 0.632121, 1e-6);
  near(rcCharge(p, 3) / 5, 0.950213, 1e-6);
});

test("the closed form satisfies the circuit equation LC v'' + RC v' + v = V", () => {
  const h = 1e-6;
  for (const r of [20, 200, 200.0001, 600]) {
    const p = { ...LC, r };
    near(rlcStep(p, 0), 0, 1e-12);
    for (const t of [0.004, 0.02, 0.05]) {
      const [a, b, c] = [rlcStep(p, t - h), rlcStep(p, t), rlcStep(p, t + h)];
      near(p.l * p.c * ((a - 2 * b + c) / h ** 2) + r * p.c * ((c - a) / (2 * h)) + b, 5, 0.02);
    }
  }
});

test("overshoot matches exp(-pi zeta / sqrt(1 - zeta^2))", () => {
  const p = { ...LC, r: 40 }; // zeta 0.2: 52.7 percent
  near(rlcFacts(p).zeta, 0.2, 1e-12);
  const peak = Math.max(...Array.from({ length: 20001 }, (_, i) => rlcStep(p, i * 5e-6)));
  near(peak / 5 - 1, 0.5266, 1e-3);
});

test("resonance: the coil and capacitor cancel, leaving V/R", () => {
  near(resonance(LC), 15.9155, 1e-4);
  const at = rlcDrive({ ...LC, r: 20 }, resonance(LC));
  near(at.amps, 0.25, 1e-9);
  near(at.leads, 0, 1e-6);
  assert.ok(rlcDrive({ ...LC, r: 20 }, 8).leads > 45);
  assert.ok(rlcDrive({ ...LC, r: 20 }, 30).leads < -45);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(rcCharge({ v: 5, r: 10e3, c: 100e-6 }, 1) < 4.75 && rcCharge({ v: 5, r: 3e3, c: 100e-6 }, 1) >= 4.75);
  const over = (r) => Math.max(...Array.from({ length: 2001 }, (_, i) => rlcStep({ ...LC, r }, i * 1e-4))) / 5 - 1;
  assert.ok(over(40) > 0.02);
  assert.ok(over(180) < 0.02 && settleTime({ ...LC, r: 180 }, 0.2) <= 0.06);
  assert.ok(settleTime({ ...LC, r: 400 }, 0.4) > 0.06);
});
