import test from "node:test";
import assert from "node:assert/strict";
import { MISSIONS, SAMPLES, harmonic, pulses, solve } from "./sim.js";

const base = { kind: "square", vdc: 400, f: 50, width: 180, ma: 0.8, mf: 21, r: 20, l: 0.02 };
const near = (got, want, by) => assert.ok(Math.abs(got - want) <= by, `${got} is not ${want}`);

test("a square wave has the odd harmonics, each one nth of the first", () => {
  const list = pulses(base);
  near(harmonic(list, 400, 1), (4 * 400) / Math.PI, 1e-6);
  near(harmonic(list, 400, 3), (4 * 400) / (3 * Math.PI), 1e-6);
  near(harmonic(list, 400, 2), 0, 1e-6);
  near(solve(base).thdV, Math.sqrt(Math.PI ** 2 / 8 - 1), 0.002);
});

test("a 120 degree step wave has no third harmonic", () => {
  const list = pulses({ ...base, kind: "step", width: 120 });
  near(harmonic(list, 400, 3), 0, 1e-6);
  near(harmonic(list, 400, 1), ((4 * 400) / Math.PI) * Math.sin(Math.PI / 3), 1e-6);
});

test("pulse width modulation puts ma times the battery in the fundamental", () => {
  for (const ma of [0.3, 0.6, 1]) near(solve({ ...base, kind: "pwm", ma }).spectrum[0], ma * 400, 0.01 * 400);
});

test("the current repeats, balances, and is smoother with more inductance", () => {
  const got = solve(base);
  near(got.i[0], -got.i[SAMPLES / 2], 0.05);
  near(got.i.reduce((a, b) => a + b, 0) / SAMPLES, 0, 0.01);
  assert.ok(solve({ ...base, kind: "pwm", l: 0.1 }).thdI < solve({ ...base, kind: "pwm", l: 0.01 }).thdI);
  near(solve({ ...base, l: 0 }).peakI, 20, 1e-9);
});

test("every game can be won, and none is won at the start", () => {
  const wins = { third: { kind: "step", width: 120 }, mains: { kind: "pwm", ma: 0.815 }, clean: { kind: "pwm", l: 0.1, mf: 51 } };
  for (const m of MISSIONS) {
    const p = { ...base, ...wins[m.id] };
    assert.ok(m.check(p, solve(p)), m.id);
    assert.ok(!m.check(base, solve(base)), `${m.id} at the start`);
  }
});
