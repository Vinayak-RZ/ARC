import test from "node:test";
import assert from "node:assert/strict";
import { dialFor, faultCurrent, race, tripTime } from "./maths.js";
import { DIALS, FAR, FEEDER, GAPS, LOAD, NEAR, ONE, RELAY_A, RELAY_B, TWO, acts, amps, gapRace, range } from "./cases.js";

const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: got ${got}, want ${want}`);

// Expected values: EEC-301 worked examples, each recomputed in Python from the IEC formula.
test("operating time of one relay on each curve", () => {
  near(tripTime({ pickup: 500, dial: 0.6 }, 4000), 1.978, 0.001, "normal inverse, 8 times pickup");
  near(tripTime({ pickup: 6.25, dial: 0.2, curve: "extreme" }, 8), 25.063, 0.001, "extremely inverse, 1.28 times pickup");
  near(tripTime({ pickup: 1, dial: 0.1, curve: "very" }, 5), 0.3375, 1e-9, "very inverse, 5 times pickup");
  assert.equal(tripTime({ pickup: 300, dial: 0.1 }, 300), Infinity);
});

test("grading two relays: 3000 A, pickups 100 and 300, 0.35 s gap", () => {
  const tB = tripTime({ pickup: 100, dial: 0.1 }, 3000);
  near(tB, 0.1989, 0.0001, "downstream time");
  near(dialFor({ pickup: 300 }, 3000, tB + 0.35), 0.1848, 0.0001, "upstream dial");
  near(tripTime({ pickup: 300, dial: 0.185 }, 2000), 0.670, 0.001, "upstream time at the smaller fault");
});

test("fault current falls along the line when the line outweighs the source", () => {
  const f = { kV: 11, source: 0.5, perKm: 4 };
  near(faultCurrent(f, 0), 12702, 1, "at the relay");
  near(faultCurrent(f, 1), 1411, 1, "at the far end");
  near(NEAR, 2443, 1, "lesson feeder at relay B");
  near(FAR, 1512, 1, "lesson feeder at the far end");
});

test("the two relays stay in order everywhere, and the tightest place is next to relay B", () => {
  const gaps = range({ min: FEEDER.busB, max: FEEDER.end, step: 0.25 }).map((x) => tripTime(RELAY_A, amps(x)) - tripTime(RELAY_B, amps(x)));
  assert.equal(Math.min(...gaps), gaps[0]);
  near(gaps[0], 0.377, 0.001, "gap next to B");
  assert.equal(acts({ x: 3.75, stuck: false }).by, "A");
  assert.equal(acts({ x: 4, stuck: false }).by, "B");
});

test("a relay that is still coasting when its count ends trips as well", () => {
  const r = { tB: 0.244, breaker: 0.1, coast: 0.1 };
  assert.deepEqual([0.43, 0.46].map((tA) => race({ ...r, tA }).tripA), [true, false]);
  assert.equal(race({ ...r, tA: 0.1 }).tripB, true);
  assert.equal(race({ ...r, tA: 0.03 }).tripB, false);
});

test("every goal can be reached and is not met at the start", () => {
  const values = (c) => (Array.isArray(c) ? c : range(c));
  for (const [name, step] of Object.entries({ ONE, TWO, DIALS, GAPS })) {
    assert.equal(step.done(step.start), false, `${name} starts done`);
    const all = Object.keys(step.controls).reduce((a, k) => a.flatMap((s) => values(step.controls[k]).map((v) => ({ ...s, [k]: v }))), [{}]);
    assert.ok(all.some(step.done), `${name} cannot be reached`);
  }
  assert.deepEqual(range(GAPS.controls.dial).filter((dial) => GAPS.done({ dial })), [0.19]);
  assert.ok(DIALS.start.pickup < LOAD);
  assert.equal(gapRace(GAPS.start.dial).tripA, true);
});
