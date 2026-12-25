import test from "node:test";
import assert from "node:assert/strict";
import { average, clips, output, rectified, smoothed, SUPPLY } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("the exact average matches adding up the wave", () => {
  for (const [peak, diodes] of [[10, 1], [10, 4], [1, 1], [1, 4], [325, 4]]) {
    const n = 200000;
    let sum = 0;
    for (let i = 0; i < n; i += 1) sum += rectified(peak, diodes, (2 * Math.PI * (i + 0.5)) / n);
    near(average(peak, diodes), sum / n, 1e-4 * peak);
  }
  near(average(1e6, 1) / 1e6, 1 / Math.PI, 1e-6);
  near(average(1e6, 4) / 1e6, 2 / Math.PI, 1e-5);
});

test("a big capacitor's ripple is close to I / (2 f C), and always below it", () => {
  for (const uf of [1000, 2000, 4000]) {
    const { ripple, points } = smoothed(uf * 1e-6);
    const amps = points.reduce((s, p) => s + p[1], 0) / points.length / SUPPLY.load;
    const rule = amps / (2 * SUPPLY.hz * uf * 1e-6);
    assert.ok(ripple < rule && ripple > 0.6 * rule, `${uf}: ${ripple} against ${rule}`);
  }
});

test("on average the diodes carry exactly the load's current, in taller spikes for a bigger capacitor", () => {
  const mean = (r, i) => r.points.slice(1).reduce((s, p) => s + p[i], 0) / (r.points.length - 1);
  const [a, b] = [smoothed(200e-6), smoothed(2000e-6)];
  for (const r of [a, b]) near(mean(r, 2), mean(r, 1) / SUPPLY.load, 0.01);
  assert.ok(b.spike > 1.3 * a.spike);
});

test("the transistor stage: 50 uA gives 5 mA and 5 V, and clips at both ends", () => {
  near(output(50), 5);
  near(output(200), 0.2);
  near(output(-5), 10);
  assert.deepEqual([clips(20, 30).top, clips(80, 30).bottom, clips(50, 40).top, clips(50, 40).bottom], [true, true, false, false]);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(average(10, 1) < 4 && average(10, 4) > 4);
  assert.ok(smoothed(50e-6).ripple > 1 && smoothed(2000e-6).ripple < 1);
});
