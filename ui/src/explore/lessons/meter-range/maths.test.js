import test from "node:test";
import assert from "node:assert/strict";
import { loaded, multiplier, shunt, split } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);
const METER = { im: 0.001, rm: 100 };

test("shunt: 1 mA, 100 ohm meter reading 100 mA needs 0.1 V across 99 mA", () => {
  const rs = shunt({ ...METER, total: 0.1 });
  near(rs, 0.1 / 0.099);
  const s = split({ rm: 100, rs, total: 0.1 });
  near(s.meter, 0.001);
  near(s.meter + s.shunt, 0.1);
});

test("multiplier: 10 V at 1 mA is 10 kilohm in all, 100 of it the meter", () => {
  near(multiplier({ ...METER, volts: 10 }), 9900);
});

test("loading: 200k across one of two 100k resistors on 10 V reads 4 V, not 5", () => {
  // 100k parallel 200k is 66.67k; 10 × 66.67 / 166.67 = 4.
  const l = loaded({ volts: 10, r: 100e3, rv: 200e3 });
  near(l.real, 5);
  near(l.read, 4);
  assert.ok(loaded({ volts: 10, r: 100e3, rv: 10e6 }).read > 4.97);
});

test("each goal starts unmet and can be met", () => {
  const meterAt = (rs) => split({ rm: 100, rs, total: 0.1 }).meter / 0.001;
  assert.ok(meterAt(5) > 1.02 && Math.abs(meterAt(1.0) - 1) < 0.02);
  const voltAt = (rk) => 10 / (rk * 1000 + 100) / 0.001;
  assert.ok(voltAt(2) > 1.02 && Math.abs(voltAt(9.9) - 1) < 0.002);
  const err = (rv) => 1 - loaded({ volts: 10, r: 100e3, rv }).read / 5;
  assert.ok(err(200e3) > 0.01 && err(10e6) < 0.01);
});
