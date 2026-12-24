import test from "node:test";
import assert from "node:assert/strict";
import { angle, arcRoom, circle, inside, reading, seen, size, zoneOf } from "./maths.js";
import { ARC, CIRCLE, LINE, RATIO, ZONED, ZONES, range, zone1, zoneArc, zoneShort } from "./cases.js";

const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: got ${got}, want ${want}`);
const Z = LINE.perKm; // 100 km of it is 10 + j40 ohms

// Expected values: EEC-301 worked examples, recomputed in Python with complex numbers and a root finder.
test("fault at 60% with a 20 ohm arc, relay set to 70% of 10 + j40", () => {
  const z = seen(Z, 60, 20);
  assert.deepEqual(z.map((v) => +v.toFixed(9)), [26, 24]);
  near(size(z), 35.384, 0.001, "size");
  near(0.7 * size([10, 40]), 28.862, 0.001, "reach");
  assert.equal(inside(Z, 28.862, z), false);
  assert.equal(inside(Z, 28.862, seen(Z, 60)), true);
});

test("arc a circle can take, by fault position", () => {
  const reach = 0.7 * size([10, 40]);
  [[10, 12.9], [20, 14.62], [40, 13.79], [60, 7.9]].forEach(([km, want]) => near(arcRoom(Z, reach, km), want, 0.01, `${km} km`));
  near(arcRoom(Z, 0.8 * size([10, 40]), 50), 15.0, 0.01, "80% setting, 50 km");
  assert.equal(arcRoom(Z, reach, 75), 0);
});

test("a 6 ohm arc costs a 30 ohm mho relay at 75 degrees 9% of its reach", () => {
  const u = [Math.cos((75 * Math.PI) / 180), Math.sin((75 * Math.PI) / 180)];
  assert.equal(inside(u, 30, seen(u, 27.27, 6)), true);
  assert.equal(inside(u, 30, seen(u, 27.29, 6)), false);
});

test("a point closer than the reach can still be outside the circle", () => {
  // Comparing sizes alone is the test for a circle centred on the relay, not for a mho relay.
  const z = seen(Z, 20, 20);
  assert.ok(size(z) < 28.862);
  assert.equal(inside(Z, 28.862, z), false);
});

test("the circle passes through the relay and through the end of the reach, and looks forward only", () => {
  const { c, r } = circle(Z, 33);
  near(size(c), r, 1e-9, "through zero");
  near(angle(c), 75.964, 0.001, "line angle");
  assert.equal(zone1(-5), false);
  assert.equal(zoneOf(Z, ZONES, seen(Z, -5)), 0);
});

test("V ÷ I does not depend on the source", () => {
  for (const source of [15, 60, 200]) {
    const { volts, amps } = reading(LINE, 60, source);
    near(volts / amps, 24.739, 0.001, `source ${source}`);
  }
  near(reading(LINE, 60, 15).amps, 3196, 1, "strong source current");
  near(reading(LINE, 60, 60).amps, 1499, 1, "weak source current");
});

test("zones, with the relay reading 10% short", () => {
  assert.deepEqual([80, 92, 100, 130, 140, 160].map((km) => zoneShort(km, 80)), [1, 2, 2, 2, 3, 3]);
  assert.deepEqual([100, 111, 112].map((km) => zoneShort(km, 100)), [1, 1, 2]);
  assert.equal(range(ZONED.controls.km).some((km) => ZONED.done({ km, reach: 80 })), false);
  assert.equal(zoneArc(50, 40), 0);
});

test("every goal can be reached and is not met at the start", () => {
  const values = (c) => (Array.isArray(c) ? c : range(c));
  for (const [name, step] of Object.entries({ RATIO, CIRCLE, ZONED, ARC })) {
    assert.equal(step.done(step.start), false, `${name} starts done`);
    const all = Object.keys(step.controls).reduce((a, k) => a.flatMap((s) => values(step.controls[k]).map((v) => ({ ...s, [k]: v }))), [{}]);
    assert.ok(all.some(step.done), `${name} cannot be reached`);
  }
});
