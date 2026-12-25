import test from "node:test";
import assert from "node:assert/strict";
import { boostOut, buckAtLoad, buckOut, buckRipple, currentPoints, isClosed, ripple, squarePoints, touchLoad } from "./maths.js";

// "Python" is a separate switched time-step simulation of the circuit (500 to 1200 steps a cycle, run to steady state).
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: got ${got}, want ${want}`);
const area = (pts) => pts.slice(1).reduce((s, p, i) => s + ((p[0] - pts[i][0]) * (p[1] + pts[i][1])) / 2, 0);
const range = (a, b, step) => Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => a + i * step);
const FIVE = 5 / 12;

test("buck: worked answers and the Python simulation", () => {
  near(buckOut(24, 0.25), 6, 1e-9, "24 V at a quarter duty, EEC-303 notes");
  near(buckRipple(12, FIVE, 30e-6, 100e3), 0.9755, 0.005, "ripple, Python");
});

test("boost: two worked designs from the EEC-303 notes, recomputed, and the Python simulation", () => {
  near(boostOut(25, 0.75), 100, 1e-9, "25 V to 100 V");
  near(ripple(25, 0.75, 468.75e-6, 20e3), 2, 1e-9, "468.75 µH gives 2 A");
  near(boostOut(50, 0.4), 83.33, 0.01, "50 V at 0.4");
  near(ripple(50, 0.4, 2e-3, 20e3), 0.5, 1e-9, "2 mH gives 0.5 A");
  near(boostOut(12, 0.6), 29.997, 0.01, "Python, 12 V at 0.6");
});

test("light load: the output rises as the Python simulation does, and joins up at the edge", () => {
  const light = buckAtLoad(12, FIVE, 30e-6, 100e3, 0.2);
  near(light.vout, 7.625, 0.02, "output at 0.2 A");
  near(light.peak, 0.6095, 0.002, "peak current at 0.2 A");
  // The course form of the same result: Vo/Vin = 2 / (1 + sqrt(1 + 4K/D²)), K = 2 L f / R.
  const K = (2 * 30e-6 * 100e3) / (light.vout / 0.2);
  near(light.vout / 12, 2 / (1 + Math.sqrt(1 + (4 * K) / FIVE ** 2)), 1e-9, "resistance form");
  const edge = touchLoad(12, FIVE, 30e-6, 100e3);
  near(buckAtLoad(12, FIVE, 30e-6, 100e3, edge - 1e-9).vout, 5, 1e-6, "just below the edge");
  near(buckAtLoad(12, FIVE, 30e-6, 100e3, edge - 1e-9).rest, 0, 1e-6, "no gap at the edge");
});

test("the drawn waves have the averages they claim", () => {
  for (const amps of [0.05, 0.2, 0.6, 2]) near(area(currentPoints(buckAtLoad(12, FIVE, 30e-6, 100e3, amps), FIVE, 100e3, 1e-5)) / 1e-5, amps, 1e-9, `inductor current at ${amps} A`);
  near(area(squarePoints(7, -5, FIVE, 100e3, 1e-5)), 0, 1e-15, "inductor volts balance");
  for (const d of [0, 0.3, 0.75]) near(area(squarePoints(0, boostOut(12, d), d, 100e3, 1e-5)) / 1e-5, 12, 1e-9, "average across the boost switch");
  assert.ok(isClosed(3e-6, 0.7, 100e3) && !isClosed(18e-6, 0.7, 100e3));
});

test("every goal is reachable with its slider and not met at the start", () => {
  const five = (d) => Math.abs(buckOut(12, d) - 5) < 0.1;
  assert.ok(!five(0.7) && range(0, 1, 0.01).some(five));
  const smooth = (uH, kHz) => buckRipple(12, FIVE, uH / 1e6, kHz * 1000) <= 0.2;
  assert.ok(!smooth(30, 100) && smooth(100, 150) && smooth(37, 400));
  assert.ok(buckRipple(12, FIVE, 20e-6, 50e3) / 2 < 2, "the current stays above zero over the whole slider range");
  const touch = touchLoad(12, FIVE, 30e-6, 100e3);
  const edge = (a) => Math.abs(a - touch) <= 0.015;
  assert.ok(!edge(1.2) && range(0.05, 2, 0.01).some(edge));
  const thirty = (d) => Math.abs(boostOut(12, d) - 30) < 0.5;
  assert.ok(!thirty(0.3) && range(0, 0.75, 0.01).some(thirty));
});
