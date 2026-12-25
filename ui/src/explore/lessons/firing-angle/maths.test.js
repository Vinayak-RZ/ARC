import test from "node:test";
import assert from "node:assert/strict";
import { VM, bridgeAverage, bridgeOut, currentStops, halfWaveAverage, loadCurrent, supply, thyristorState } from "./maths.js";

// "Python" below is a separate time-step solution of L di/dt + Ri = v (fourth-order Runge-Kutta, 200 000 steps a cycle).
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: got ${got}, want ${want}`);
const mean = (f, a, b, n = 20000) => { let s = 0; for (let i = 0; i < n; i += 1) s += f(a + ((b - a) * (i + 0.5)) / n); return s / n; };
const range = (a, b, step = 1) => Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => a + i * step);

test("one thyristor with a resistor: numerical integration in Python", () => {
  near(VM, 325.27, 0.01, "peak of 230 V");
  near(halfWaveAverage(0), 103.536, 0.001, "fired at 0");
  near(halfWaveAverage(60), 77.652, 0.001, "fired at 60");
  near(halfWaveAverage(90), 51.768, 0.001, "fired at 90");
  near(halfWaveAverage(180), 0, 1e-9, "fired at 180");
});

test("inductive load: turn-off angle and average match the Python time-step solution", () => {
  for (const [a, L, stop, avg] of [[60, 0.01, 197.42, 75.28], [60, 0.05, 237.17, 53.95], [60, 0.1, 256.46, 38.01], [0, 0.1, 264.97, 56.31], [150, 0.1, 206.95, 1.314], [90, 0.03, 219.51, 39.94]]) {
    near(currentStops(a, 10, L), stop, 0.02, `stop at ${a}, ${L} H`);
    near(halfWaveAverage(a, currentStops(a, 10, L)), avg, 0.01, `average at ${a}, ${L} H`);
  }
  near(Math.max(...range(60, 230, 0.1).map((d) => loadCurrent(d, 60, 10, 0.05))), 17.183, 0.001, "peak current");
  // A second check inside the lesson: the inductor averages zero volts, so R × average current is the average output.
  const stop = currentStops(60, 10, 0.05);
  near((10 * mean((d) => loadCurrent(d, 60, 10, 0.05), 60, stop) * (stop - 60)) / 360, halfWaveAverage(60, stop), 0.01, "volts across R");
});

test("full converter: closed form against integration, and the 90° crossover", () => {
  near(bridgeAverage(0), 207.073, 0.001, "at 0");
  near(bridgeAverage(60), 103.536, 0.001, "at 60");
  near(bridgeAverage(90), 0, 1e-9, "at 90");
  near(bridgeAverage(119), -100.391, 0.001, "at 119");
  for (const a of [0, 30, 90, 140]) near(mean((d) => bridgeOut(d, a), 0, 360), bridgeAverage(a), 0.05, `waveform mean at ${a}`);
});

test("the picture agrees with the state", () => {
  assert.equal(thyristorState(35, 60), "waiting");
  assert.equal(thyristorState(100, 60), "on");
  assert.equal(thyristorState(200, 60), "reverse");
  assert.equal(thyristorState(180, 180), "reverse");
  near(supply(90), VM, 1e-9, "peak");
});

test("every goal is reachable with its slider and not met at the start", () => {
  const half = (a) => Math.abs(halfWaveAverage(a) / halfWaveAverage(0) - 0.5) < 0.02;
  assert.ok(!half(60) && range(0, 180).some(half));
  const late = (mH) => currentStops(60, 10, mH / 1000) > 240;
  assert.ok(!late(20) && range(0, 100).some(late));
  const halfBridge = (a) => Math.abs(bridgeAverage(a) / bridgeAverage(0) - 0.5) < 0.02;
  assert.ok(!halfBridge(30) && range(0, 90).some(halfBridge));
  const back = (a) => bridgeAverage(a) * 10 <= -1000;
  assert.ok(!back(70) && range(0, 160).some(back));
});
