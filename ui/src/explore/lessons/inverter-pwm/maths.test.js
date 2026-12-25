import test from "node:test";
import assert from "node:assert/strict";
import { distortion, filterParts, filtered, harmonics, passes, pwmPieces, size, squarePieces, waveAt } from "./maths.js";

// "FFT" is a separate Python calculation: a million samples of the switched wave put through a fast Fourier transform.
// "Bessel" is the closed form for sine-triangle PWM: (4/pi) J0(m pi/2) at the carrier, and so on.
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: got ${got}, want ${want}`);
const range = (a, b, step) => Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => a + i * step);
const pwm = (m, mf) => harmonics(pwmPieces(m, mf), 3 * mf + 10);

test("square wave: 4/(n pi), odd harmonics only, 48.3% distortion", () => {
  const s = size(harmonics(squarePieces, 4001));
  near(400 * s[1], 509.3, 0.05, "wanted wave from 400 V");
  near(s[3] / s[1], 1 / 3, 1e-9, "third");
  near(s[4], 0, 1e-9, "fourth");
  near(distortion(harmonics(squarePieces, 4001)), Math.sqrt(Math.PI ** 2 / 8 - 1), 2e-4, "total");
});

test("PWM spectrum matches the Bessel closed form and the FFT", () => {
  for (const [m, mf, carrier, side, twice] of [[0.8, 15, 0.8181, 0.2198, 0.3144], [0.8, 41, 0.8181, 0.2198, 0.3144], [0.5, 21, 1.0843, 0.0932, 0.3609]]) {
    const s = size(pwm(m, mf));
    near(s[1], m, 2e-4, "wanted wave equals m");
    near(s[mf], carrier, 2e-4, "at the carrier");
    near(s[mf - 2], side, 2e-4, "two below the carrier");
    near(s[2 * mf + 1], twice, 2e-4, "beside twice the carrier");
    near(s[2 * mf], 0, 1e-6, "nothing at twice the carrier");
    near(Math.max(s[3], s[5]), 0, 1e-3, "no low harmonics");
  }
});

test("the 10 kHz quiz from the EEC-303 notes: 9900 and 20150 Hz exist, 9950 and 10050 Hz do not", () => {
  const s = size(harmonics(pwmPieces(0.8, 200), 410));
  assert.ok(s[198] > 0.1 && s[403] > 0.05);
  near(s[199], 0, 1e-6, "9950 Hz");
  near(s[201], 0, 1e-6, "10050 Hz");
});

test("distortion after the filter matches the FFT calculation", () => {
  const sq = harmonics(squarePieces, 999);
  for (const [corner, want] of [[50, 0.0535], [75, 0.091], [80, 0.1007], [200, 0.3148], [500, 0.4222]]) near(distortion(filtered(sq, 50, corner)), want, 2e-4, `square at ${corner} Hz`);
  for (const [mf, want] of [[9, 0.8727], [21, 0.2459], [49, 0.0461], [69, 0.0232]]) near(distortion(filtered(pwm(0.8, mf), 50, 500)), want, 3e-4, `PWM at ${mf}`);
});

test("the filter's parts give the filter that is drawn", () => {
  const { L, C } = filterParts(500, 10);
  for (const hz of [50, 500, 2500]) {
    const w = 2 * Math.PI * hz;
    near(1 / Math.hypot(1 - w * w * L * C, (w * L) / 10), passes(hz, 500), 1e-9, `gain at ${hz} Hz`);
    near(size(filtered([[0, 0], [0.3, 0.4]], hz, 500))[1], 0.5 * passes(hz, 500), 1e-9, `terms at ${hz} Hz`);
  }
  near(waveAt(harmonics(squarePieces, 999), 0.25), 1, 1e-3, "the terms rebuild the wave");
});

test("every goal is reachable with its slider and not met at the start", () => {
  const sq = harmonics(squarePieces, 99);
  const clean = (corner) => distortion(filtered(sq, 50, corner)) < 0.1;
  assert.ok(!clean(500) && range(50, 500, 5).some(clean));
  const mains = (m) => Math.abs(m * 400 - 325) < 5;
  assert.ok(!mains(0.5) && range(0, 1, 0.01).some(mains));
  const fast = (mf) => distortion(filtered(pwm(0.8, mf), 50, 500)) < 0.05;
  assert.ok(!fast(21) && range(9, 69, 2).some(fast));
  assert.ok(range(4, 20, 0.5).includes(10));
});
