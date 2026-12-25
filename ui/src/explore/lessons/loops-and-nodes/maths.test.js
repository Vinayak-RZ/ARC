import test from "node:test";
import assert from "node:assert/strict";
import { ANSWER, LED, SUPPLY, bulbs, into, ledCurrent, surplus } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("around the loop, the falls add up to the rise", () => {
  for (const r of [100, 470, 1000]) near((ledCurrent(r) / 1000) * r + LED.led, LED.battery);
});

test("bulbs in parallel: what leaves the battery is what the bulbs take", () => {
  for (const n of [1, 3, 8]) {
    const b = bulbs(n);
    near(b.each, b.volts / SUPPLY.bulb);
    near(b.total, n * b.each);
  }
  near(bulbs(0).volts, 12);
});

test("the node settles where nothing is left over", () => {
  near(surplus(ANSWER), 0);
  near(ANSWER, 36 / 7);
  near(into(ANSWER)[0] + into(ANSWER)[1], -into(ANSWER)[2]);
});

test("each goal starts unmet and can be met", () => {
  const ok = (r) => ledCurrent(r) >= 10 && ledCurrent(r) <= 20;
  assert.ok(!ok(150) && ok(470) && !ok(1000));
  assert.ok(bulbs(1).total < 10 && bulbs(5).total < 10 && bulbs(6).total > 10);
  assert.ok(Math.abs(surplus(8)) > 0.05 && Math.abs(surplus(5.15)) < 0.05);
});
