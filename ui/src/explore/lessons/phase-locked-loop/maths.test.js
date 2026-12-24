import test from "node:test";
import assert from "node:assert/strict";
import { RADIO, follow, hear, noise, rate, settles, slipsPerSecond } from "./maths.js";

const near = (got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("in lock the simulated gap ends at asin(offset / pull)", () => {
  near(follow(100, 120, 60).at(-1)[1], Math.asin(100 / 120), 1e-4);
  near((settles(800, 1000) * 180) / Math.PI, 53.13, 0.01);
  near(rate(settles(80, 100), 80, 100), 0, 1e-9);
});

test("a small gap follows the linear loop, 2 pi offset / K (1 - e^-Kt)", () => {
  const [offset, pull] = [5, 500];
  for (const [ms, g] of follow(offset, pull, 3).filter((_, i) => i % 100 === 0)) near(g, (offset / pull) * (1 - Math.exp((-2 * Math.PI * pull * ms) / 1000)), 1e-6);
});

test("out of lock it slips sqrt(offset^2 - pull^2) turns a second", () => {
  assert.equal(settles(125, 100), null);
  near(slipsPerSecond(125, 100), 75, 1e-9);
  near(follow(125, 100, 2000, 60000).at(-1)[1] / (2 * Math.PI) / 2, 75, 0.5);
});

test("the noise is repeatable, centred and of unit size", () => {
  const n = noise(20000);
  assert.deepEqual(noise(5), noise(5));
  near(n.reduce((a, b) => a + b, 0) / n.length, 0, 0.03);
  near(Math.sqrt(n.reduce((a, b) => a + b * b, 0) / n.length), 1, 0.02);
});

test("too little pull lags, too much lets noise in: the best is in between", () => {
  const pulls = Array.from({ length: 60 }, (_, i) => 45 * 1.05 ** i);
  const misses = pulls.map((p) => hear(p).miss);
  const best = misses.indexOf(Math.min(...misses));
  assert.ok(best > 5 && best < 50, `best at ${pulls[best]}`);
  assert.ok(misses[0] > 1.3 * misses[best] && misses.at(-1) > 1.3 * misses[best]);
  assert.ok(hear(600, 0).miss < hear(100, 0).miss, "without noise more pull is always better");
  assert.ok(RADIO.swing < 45);
});
