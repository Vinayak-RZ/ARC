import test from "node:test";
import assert from "node:assert/strict";
import { STATIONS, cheapest, cost, nextMw, restsAt, ride } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);
const total = (p, load = 300) => cost(STATIONS[0], p) + cost(STATIONS[1], load - p);

test("the cheapest split has equal cost for the next megawatt, and beats every other split", () => {
  const p = cheapest(300);
  near(p, 186.6667, 1e-4);
  near(nextMw(STATIONS[0], p), nextMw(STATIONS[1], 300 - p));
  for (let q = 0; q <= 300; q += 1) assert.ok(total(q) >= total(p));
  near(nextMw(STATIONS[0], 100), cost(STATIONS[0], 100.5) - cost(STATIONS[0], 99.5), 1e-6);
});

test("with droop alone the frequency rests at 50 (1 - jump / (1/R + D))", () => {
  near(restsAt(0.1, 0.05), 49.7619, 1e-4);
  for (const droop of [0.03, 0.05, 0.1]) near(ride({ jump: 0.1, droop }, 60).at(-1)[1], restsAt(0.1, droop), 1e-4);
});

test("the correction brings it back to 50, and the stations then supply the whole jump", () => {
  const [, hz, extra] = ride({ jump: 0.1, droop: 0.05, agc: 4 }, 80).at(-1);
  near(hz, 50, 1e-4);
  near(extra, 0.1, 1e-4);
});

test("too steep a reaction swings for ever, as the Routh test says", () => {
  // 2H Tg Tt s^3 + (D Tg Tt + 2H (Tg + Tt)) s^2 + (2H + D (Tg + Tt)) s + D + 1/R
  const [H2, Tg, Tt, D] = [10, 0.2, 0.5, 1];
  const limit = 1 / (((D * Tg * Tt + H2 * (Tg + Tt)) * (H2 + D * (Tg + Tt))) / (H2 * Tg * Tt) - D);
  near(limit, 0.0133, 1e-4);
  const swing = (droop) => { const t = ride({ jump: 0.1, droop }, 30).slice(-100).map((p) => p[1]); return Math.max(...t) - Math.min(...t); };
  assert.ok(swing(limit * 0.9) > 0.5 && swing(limit * 1.3) < 0.05);
});
