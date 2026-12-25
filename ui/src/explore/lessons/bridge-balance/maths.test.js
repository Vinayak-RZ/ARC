import test from "node:test";
import assert from "node:assert/strict";
import { balancedResistor, bridge, maxwell, maxwellReading } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("Wheatstone: divider voltages by hand", () => {
  // 10 V, 1k over 500 on the left gives 10/3 V; 1k over 640 on the right gives 6400/1640 V.
  const b = bridge({ a: 1000, b: 1000, c: 500, d: 640, volts: 10 });
  near(b.left[0], 10 / 3);
  near(b.right[0], 6400 / 1640);
});

test("balance does not depend on the battery", () => {
  for (const volts of [1, 4.5, 10]) near(bridge({ a: 1000, b: 1000, c: 640, d: 640, volts }).size, 0);
});

test("ratio arms multiply the knob", () => {
  assert.equal(balancedResistor({ a: 100, b: 10000, c: 470 }), 47000);
  near(bridge({ a: 100, b: 10000, c: 470, d: 47000, volts: 10 }).size, 0);
});

test("Maxwell: the balance equations null the detector, at any frequency", () => {
  // Rx = R2 R3 / R1 = 250000/5000 = 50 ohm; Lx = R2 R3 C1 = 250000 × 0.8 µF = 0.2 H.
  const set = { r1: 5000, c1: 0.8e-6, r2: 500, r3: 500 };
  const read = maxwellReading(set);
  near(read.r, 50);
  near(read.l, 0.2);
  for (const f of [50, 400, 1000]) near(maxwell({ ...set, coil: read, f, volts: 5 }).size, 0, 1e-12);
  assert.ok(maxwell({ ...set, c1: 0.5e-6, coil: read, f: 400, volts: 5 }).size > 0.1);
  assert.ok(maxwell({ ...set, r1: 3000, coil: read, f: 400, volts: 5 }).size > 0.001);
});
