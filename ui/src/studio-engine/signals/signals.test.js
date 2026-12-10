import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SHAPES, makeSignal, transformOf, linspace, support } from "./library.js";
import { convDT, convCT, convGrids, overlapAt, trapz } from "./convolve.js";
import { seriesCoeffs, partialSum, dftMagnitude, aliasOf, sample } from "./fourier.js";
import { polyFromRoots, toCoeffs, freqResp, residues, impulseAt, stepAt, stability, roc } from "./laplace.js";

const PI = Math.PI;
const near = (a, b, tol = 1e-9, msg = "") =>
  assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${msg} got ${a}, want ${b}`);

describe("library", () => {
  it("applies amplitude, width, shift and reversal", () => {
    const x = makeSignal("exp", { amp: 2, width: 0.5, shift: 1 });
    near(x(1.5), 2 * Math.exp(-1));
    near(x(0.9), 0);
    const r = makeSignal("exp", { reverse: true });
    near(r(-1), Math.exp(-1));
    near(r(1), 0);
  });

  it("closed-form transform matches numeric integration for every finite-FT shape", () => {
    const ts = linspace(-60, 60, 240001);
    for (const shape of ["rect", "tri", "gaussian", "exp"]) {
      const params = { amp: 1.5, width: 0.8, shift: 0.3, reverse: shape === "exp" };
      const x = makeSignal(shape, params);
      const X = transformOf(shape, params);
      const xs = ts.map(x);
      for (const f of [0, 0.37, 1.1]) {
        const re = trapz(ts, xs.map((v, i) => v * Math.cos(2 * PI * f * ts[i])));
        const im = trapz(ts, xs.map((v, i) => -v * Math.sin(2 * PI * f * ts[i])));
        const [wr, wi] = X(f);
        near(re, wr, 2e-3, `${shape} re(f=${f})`);
        near(im, wi, 2e-3, `${shape} im(f=${f})`);
      }
    }
  });

  it("periodic and non-integrable shapes have no closed-form transform", () => {
    assert.equal(transformOf("square"), null);
    assert.equal(transformOf("step"), null);
    assert.ok(SHAPES.square.periodic && !SHAPES.rect.periodic);
  });

  it("rejects unknown shapes and non-positive width", () => {
    assert.throws(() => makeSignal("nope"));
    assert.throws(() => makeSignal("rect", { width: 0 }));
  });
});

describe("support", () => {
  it("covers each shape where it is non-negligible, for any width and shift", () => {
    assert.deepEqual(support("rect", { width: 4 }), [-2, 2]);
    assert.deepEqual(support("exp", { width: 0.2, shift: 2 }), [2, 2 + 7 * 0.2]);
    assert.deepEqual(support("exp", { width: 1, reverse: true }), [-7, 0]);
    for (const shape of ["rect", "tri", "gaussian", "exp", "sinc"]) {
      const v = { amp: 1, width: 37, shift: -120, reverse: false };
      const x = makeSignal(shape, v);
      const [a, b] = support(shape, v);
      // Outside the support the shape is small next to its peak.
      for (const t of [a - 5, b + 5]) assert.ok(Math.abs(x(t)) < 0.06, `${shape} at ${t}: ${x(t)}`);
    }
  });
});

describe("convolution", () => {
  it("discrete matches the hand result and solver default", () => {
    assert.deepEqual(convDT([1, 2, 3], [1, 1], -1, 2), { y: [1, 3, 5, 3], start: 1 });
    assert.deepEqual(convDT([], [1]).y, []);
  });

  it("rect * rect is a triangle", () => {
    const rect = makeSignal("rect");
    const taus = linspace(-2, 2, 4001);
    const y = convCT(rect, rect, [-1.5, -0.5, 0, 0.5, 1], taus);
    [0, 0.5, 1, 0.5, 0].forEach((want, i) => near(y[i], want, 2e-3));
  });

  it("overlap area at t equals y(t)", () => {
    const x = makeSignal("exp");
    const h = makeSignal("rect", { shift: 0.5 });
    const taus = linspace(-1, 6, 7001);
    // y(t) = 1 − e^(−t) for 0 ≤ t ≤ 1
    near(overlapAt(x, h, 0.7, taus).area, 1 - Math.exp(-0.7), 1e-4);
    near(convCT(x, h, [0.7], taus)[0], 1 - Math.exp(-0.7), 1e-4);
  });
});

describe("convolution grids", () => {
  it("follows the signals for course-style values: rect(t/4) * e^(−5t)u(t−2)", () => {
    const xs = { shape: "rect", amp: 1, width: 4, shift: 0, reverse: false };
    const hs = { shape: "exp", amp: 1, width: 0.2, shift: 2, reverse: false };
    const { view, taus, ts, coarse } = convGrids(xs, hs);
    assert.ok(view[0] < -2 && view[1] > 2 + 2 + 1.4, `view ${view}`);
    assert.equal(coarse, false);
    // y peaks where the whole rect has been swept by the exponential: at t = 2 + 2 = 4,
    // y = ∫₀² e^(−5u) du = (1 − e^(−10))/5.
    const y = convCT(makeSignal("rect", xs), makeSignal("exp", hs), ts, taus);
    const peak = Math.max(...y);
    near(peak, (1 - Math.exp(-10)) / 5, 2e-3);
  });

  it("flags a grid too coarse for a very narrow signal over a long span", () => {
    const xs = { shape: "rect", amp: 1, width: 0.001, shift: 0, reverse: false };
    const hs = { shape: "rect", amp: 1, width: 500, shift: 0, reverse: false };
    assert.equal(convGrids(xs, hs).coarse, true);
  });
});

describe("fourier series", () => {
  const T = 1;
  const coeffs = (shape) => seriesCoeffs(makeSignal(shape), T, 9);
  const bOf = (c, n) => c.harmonics[n - 1].bn;
  const aOf = (c, n) => c.harmonics[n - 1].an;

  it("square, triangle and sawtooth match solvers.signals.fourier_series_std", () => {
    const sq = coeffs("square");
    const tr = coeffs("triangle");
    const sw = coeffs("sawtooth");
    for (let n = 1; n <= 9; n += 1) {
      near(bOf(sq, n), n % 2 ? 4 / (n * PI) : 0, 1e-3, `square b${n}`);
      near(bOf(tr, n), n % 2 ? (8 / (n * n * PI * PI)) * (-1) ** ((n - 1) / 2) : 0, 1e-3, `triangle b${n}`);
      near(bOf(sw, n), (2 / (n * PI)) * (-1) ** (n + 1), 1e-3, `sawtooth b${n}`);
      near(aOf(sq, n), 0, 1e-9);
    }
  });

  it("rectified sines put their harmonics on even n", () => {
    const half = coeffs("half_rect_sine");
    near(half.a0, 1 / PI, 1e-6);
    near(bOf(half, 1), 0.5, 1e-6);
    near(aOf(half, 2), -2 / (3 * PI), 1e-6);
    near(aOf(half, 3), 0, 1e-6);
    const full = coeffs("full_rect_sine");
    near(full.a0, 2 / PI, 1e-6);
    near(aOf(full, 1), 0, 1e-6);
    near(aOf(full, 2), -4 / (3 * PI), 1e-6);
  });

  it("partial sum shows the Gibbs overshoot near 9% of the jump", () => {
    const c = seriesCoeffs(makeSignal("square"), T, 199);
    let peak = 0;
    for (let t = 0; t < 0.05; t += 1e-5) peak = Math.max(peak, partialSum(c, t));
    near(peak, 1.17898, 2e-3); // jump 2 · 0.0895 above 1
  });
});

describe("dft and sampling", () => {
  it("finds the dominant bin like numpy rfft", () => {
    const fs = 8;
    const xs = Array.from({ length: 8 }, (_, n) => Math.cos((2 * PI * n) / 8));
    const d = dftMagnitude(xs, fs);
    assert.equal(d.magnitude.length, 5);
    near(d.magnitude[1], 4);
    near(d.dominantHz, 1);
  });

  it("radix-2 FFT agrees with the direct DFT", () => {
    const xs = Array.from({ length: 64 }, (_, n) => Math.sin(n * 0.7) + 0.3 * Math.cos(n * 2.1) + (n % 5));
    const fast = dftMagnitude(xs, 1).magnitude;
    fast.forEach((v, k) => {
      let re = 0;
      let im = 0;
      xs.forEach((x, n) => {
        re += x * Math.cos((-2 * PI * k * n) / 64);
        im += x * Math.sin((-2 * PI * k * n) / 64);
      });
      near(v, Math.hypot(re, im), 1e-9, `bin ${k}`);
    });
    assert.equal(dftMagnitude(xs.slice(0, 63), 1).magnitude.length, 32); // O(N²) branch
  });

  it("alias rule matches solvers.signals.sampling_alias", () => {
    assert.deepEqual(aliasOf(100, 80), { aliasHz: 20, nyquistOk: false });
    assert.deepEqual(aliasOf(30, 100), { aliasHz: 30, nyquistOk: true });
    assert.equal(sample(Math.sin, 10, 0, 1).ts.length, 11);
  });
});

describe("laplace", () => {
  const second = { poles: [[-500, 866.0254037844386], [-500, -866.0254037844386]], gain: 1e6 };

  it("builds real coefficients from roots", () => {
    assert.deepEqual(polyFromRoots([[-1, 0], [-2, 0]]), [1, 3, 2]);
    const { num, den } = toCoeffs(second);
    assert.deepEqual(num, [1e6]);
    near(den[1], 1000);
    near(den[2], 1e6);
  });

  it("inverse at t matches the laplace-inverse-study recipe", () => {
    near(impulseAt({ poles: [[-1, 0], [-2, 0]] }, 1), Math.exp(-1) - Math.exp(-2), 1e-12);
  });

  it("series RLC step overshoot matches the README run (11.630 V for 10 V)", () => {
    const tp = PI / 866.0254037844386;
    near(10 * stepAt(second, tp), 11.630, 1e-4);
    near(stepAt(second, 1), 1, 1e-9);
  });

  it("handles a repeated pole and a direct term", () => {
    near(impulseAt({ poles: [[-1, 0], [-1, 0]] }, 1), Math.exp(-1), 1e-5);
    const hp = { zeros: [[0, 0]], poles: [[-1, 0]] };
    assert.equal(residues(hp).direct, 1);
    near(impulseAt(hp, 0.5), -Math.exp(-0.5), 1e-12);
    near(stepAt(hp, 0.5), Math.exp(-0.5), 1e-9);
    assert.throws(() => residues({ zeros: [[0, 0]], poles: [] }));
  });

  it("frequency response is H on the jω axis", () => {
    const r = freqResp({ poles: [[-1, 0]] }, 1);
    near(r.mag, Math.SQRT1_2);
    near(r.phaseDeg, -45);
  });

  it("classifies stability and the region of convergence", () => {
    assert.equal(stability(second.poles), "stable");
    assert.equal(stability([[0, 1], [0, -1]]), "marginal");
    assert.equal(stability([[0.1, 0]]), "unstable");
    assert.deepEqual(roc([[-1, 0], [-3, 0]]), { from: -1, to: Infinity });
    assert.deepEqual(roc([[-1, 0], [-3, 0]], "anticausal"), { from: -Infinity, to: -3 });
  });
});
