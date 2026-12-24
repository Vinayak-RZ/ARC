import test from "node:test";
import assert from "node:assert/strict";
import { chain, inverting } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("0.5 V with 1k and 8k gives -4 V, and the minus input sits at 0", () => {
  const a = inverting({ vin: 0.5, rin: 1, rf: 8 });
  near(a.out, -4);
  near(a.minus, 0);
});

test("a finite gain satisfies out = -A × (minus input)", () => {
  for (const open of [20, 1000, 2e5]) {
    const a = inverting({ vin: 0.5, rin: 1, rf: 10, open });
    near(a.out, -open * a.minus, 1e-6);
  }
  near(inverting({ vin: 0.5, rin: 1, rf: 10, open: 1000 }).gain, -9.8912, 1e-4);
});

test("past the supply the output stops and the minus input is pulled away from 0", () => {
  const a = inverting({ vin: 0.5, rin: 1, rf: 30 });
  assert.equal(a.out, -12);
  assert.ok(a.clipped && a.minus > 0.05);
});

test("bandwidth is gain-bandwidth over gain, so two smaller stages beat one", () => {
  near(chain({ total: 100, stages: 1, gbw: 1e6 }, 1e4), 100 / Math.SQRT2, 1e-9);
  near(chain({ total: 100, stages: 1, gbw: 1e6 }, 2e4), 44.72, 0.01);
  near(chain({ total: 100, stages: 2, gbw: 1e6 }, 2e4), 96.15, 0.01);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(Math.abs(inverting({ vin: 0.5, rin: 1, rf: 3 }).out + 4) > 0.05);
  const err = (open) => 1 - inverting({ vin: 0.5, rin: 1, rf: 10, open }).gain / -10;
  assert.ok(err(30) > 0.001 && err(1e5) < 0.001);
});
