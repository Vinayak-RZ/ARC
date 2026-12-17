import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { compileExpr, exprExtent } from "./expr.js";
import { makeSignal, makePeriodic, support, transformOf, linspace } from "./library.js";
import {
  seriesCoeffs,
  numericTransform,
  symmetry,
  filterSeries,
  essentialBandwidth,
  reconstruct,
  holdResponse,
  sample,
} from "./fourier.js";
import { trapz } from "./convolve.js";
import { practicalFilter, idealImpulse } from "./filters.js";
import { dtft, dtfs, discretePeriod } from "./discrete.js";

const PI = Math.PI;
const near = (a, b, tol = 1e-9, msg = "") =>
  assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${msg} got ${a}, want ${b}`);
const f = (text, v = "t") => compileExpr(text, v).fn;

describe("typed signals", () => {
  it("reads the forms students write", () => {
    near(f("exp(-2t)*u(t)")(0.5), Math.exp(-1));
    near(f("exp(-2t)u(t)")(-1), 0);
    near(f("2sin(3t)")(0.1), 2 * Math.sin(0.3));
    near(f("3(t+1)^2")(1), 12);
    near(f("-t^2")(3), -9);
    near(f("2^-1")(0), 0.5);
    near(f("cos(2*pi*3*t)")(1 / 3), 1);
    near(f("rect(t/4)*cos(10t)")(1), Math.cos(10));
    near(f("e^(-t/2)")(2), Math.exp(-1));
    near(f("sin(t)cos(t)")(1), Math.sin(1) * Math.cos(1));
    near(f("π·t²")(2), 4 * PI);
    near(f("1e-3 t")(2), 2e-3);
    near(f("sinc(t)")(0), 1);
    near(f("tri(t) + gauss(t)")(0), 2);
  });

  it("uses u[0] = 1 and δ[n] for sequences, u(0) = ½ for continuous time", () => {
    assert.equal(f("u(t)")(0), 0.5);
    assert.equal(f("u(n)", "n")(0), 1);
    assert.equal(f("0.8^n*u(n)", "n")(-1), 0);
    near(f("0.8^n*u(n)", "n")(2), 0.64);
    assert.equal(f("delta(n-2)", "n")(2), 1);
  });

  it("refuses anything that isn't a signal, with a reason", () => {
    const err = (text, v) => compileExpr(text, v).error;
    assert.match(err("exp(-2x)"), /unknown name "x"/i);
    assert.match(err("sin t"), /sin needs brackets/i);
    assert.match(err("(t+1"), /never closed/i);
    assert.match(err("t)"), /unexpected "\)"/i);
    assert.match(err("delta(t)"), /not a function you can draw/i);
    assert.match(err("alert(1)"), /unknown name "alert"/i);
    assert.match(err("t;1"), /can't read ";"/i);
    assert.match(err("n+1", "t"), /use t as the variable/i);
    assert.match(err(""), /Type a signal/i);
    assert.match(err("t".repeat(201)), /under 200/i);
  });

  it("finds where a typed signal lives", () => {
    const { extent, endless } = exprExtent("exp(-2t)*u(t)");
    near(extent[0], 0, 0.02);
    assert.ok(extent[1] > 3 && extent[1] < 4, `exp(-2t) dies out by about t = 3.5, got ${extent[1]}`);
    assert.equal(endless, false);
    assert.equal(exprExtent("sin(t)").endless, true);
    const [a, b] = support("custom", { expr: "rect(t/2)", width: 1, shift: 3 });
    near(a, 2, 0.02);
    near(b, 4, 0.02);
  });

  it("a typed rect behaves exactly like the library rect", () => {
    const typed = makeSignal("custom", { expr: "rect(t)", amp: 2, width: 0.5, shift: 1 });
    const lib = makeSignal("rect", { amp: 2, width: 0.5, shift: 1 });
    for (const t of [-1, 0.8, 0.9, 1, 1.2, 1.3]) near(typed(t), lib(t));
    assert.equal(transformOf("custom", { expr: "rect(t)" }), null);
  });
});

describe("numeric transform", () => {
  it("matches the closed form for e^(−2t)u(t): 1/(2 + j2πf)", () => {
    const x = makeSignal("custom", { expr: "exp(-2t)*u(t)" });
    const X = numericTransform(x, -1, 12, 26001);
    for (const fq of [0, 0.3, 1.5]) {
      const [re, im] = X(fq);
      const w = 2 * PI * fq;
      near(re, 2 / (4 + w * w), 1e-4, `re at ${fq}`);
      near(im, -w / (4 + w * w), 1e-4, `im at ${fq}`);
    }
  });
});

describe("Fourier series additions", () => {
  it("spots even, odd and half-wave symmetry", () => {
    assert.deepEqual(symmetry(makePeriodic("square", { T: 1 }), 1), { even: false, odd: true, halfWave: true });
    assert.deepEqual(symmetry(makePeriodic("pulse_train", { T: 1, duty: 0.25 }), 1), { even: true, odd: false, halfWave: false });
    assert.deepEqual(symmetry(makePeriodic("full_rect_sine", { T: 1 }), 1), { even: true, odd: false, halfWave: false });
  });

  it("pulse train of duty d: a₀ = d, aₙ = (2/nπ) sin(nπd)", () => {
    const d = 0.25;
    const c = seriesCoeffs(makePeriodic("pulse_train", { T: 2, duty: d }), 2, 5);
    near(c.a0, d, 1e-6);
    for (const h of c.harmonics) {
      near(h.an, (2 / (h.n * PI)) * Math.sin(h.n * PI * d), 2e-3, `a${h.n}`);
      near(h.bn, 0, 1e-9);
    }
  });

  it("the course's e^(−t/2) over 0 ≤ t < π: a₀ = (2/π)(1 − e^(−π/2))", () => {
    const T = PI;
    const c = seriesCoeffs(makePeriodic("custom", { T, expr: "exp(-t/2)" }), T, 4, 1 << 15);
    near(c.a0, (2 / PI) * (1 - Math.exp(-PI / 2)), 1e-4);
    // Lathi: aₙ = 0.504·2/(1 + 16n²), bₙ = 0.504·8n/(1 + 16n²), with 0.504 = a₀.
    for (const h of c.harmonics) {
      near(h.an, (0.504 * 2) / (1 + 16 * h.n ** 2), 2e-3, `a${h.n}`);
      near(h.bn, (0.504 * 8 * h.n) / (1 + 16 * h.n ** 2), 2e-3, `b${h.n}`);
    }
  });

  it("a low-pass RC scales each harmonic by 1/√(1 + (f/fc)²)", () => {
    const c = seriesCoeffs(makePeriodic("square", { T: 1 }), 1, 5);
    const y = filterSeries(c, "lowpass", 2);
    for (const [i, h] of y.harmonics.entries()) near(h.amp, c.harmonics[i].amp / Math.hypot(1, h.n / 2), 1e-9);
    near(filterSeries(c, "highpass", 2).a0, 0);
  });
});

describe("bandwidth and reconstruction", () => {
  it("rect(t) keeps 90.3% of its energy within its first null at 1 Hz", () => {
    const fs = linspace(-50, 50, 100001);
    const mags = fs.map((v) => Math.abs(transformOf("rect", {})(v)[0]));
    near(essentialBandwidth(fs, mags, 1, 0.9), 0.85, 0.06);
    assert.ok(essentialBandwidth(fs, mags, 1, 0.9) < 1);
  });

  it("zero-order hold is a staircase, first-order hold joins the dots", () => {
    const x = (t) => t * t;
    const { ts, xs } = sample(x, 2, 0, 2);
    near(reconstruct("zoh", ts, xs, 2, 0.7), 0.25);
    near(reconstruct("foh", ts, xs, 2, 0.75), (0.25 + 1) / 2);
    near(holdResponse("zoh", 1, 2), 2 / PI);
    near(holdResponse("foh", 1, 2), (2 / PI) ** 2);
  });
});

describe("filters", () => {
  it("the ideal low-pass h(t) is non-zero before t = 0", () => {
    assert.ok(Math.abs(idealImpulse("lowpass", 1, 0, 0)(-0.25)) > 0.5);
  });

  it("a long truncated low-pass passes DC and blocks well above the cutoff", () => {
    const { H } = practicalFilter({ type: "lowpass", W: 1, f0: 0, td: 0, L: 40, taper: "hamming" });
    near(Math.hypot(...H(0)), 1, 0.01);
    assert.ok(Math.hypot(...H(2)) < 0.01);
    const hp = practicalFilter({ type: "highpass", W: 1, f0: 0, td: 0, L: 40, taper: "hamming" });
    assert.ok(Math.hypot(...hp.H(0)) < 0.01);
    near(Math.hypot(...hp.H(3)), 1, 0.01);
  });
});

describe("discrete-time Fourier", () => {
  it("DTFT of 0.8ⁿu[n] is 1/(1 − 0.8e^{−jΩ})", () => {
    const ns = Array.from({ length: 200 }, (_, n) => n);
    const xs = ns.map((n) => 0.8 ** n);
    for (const w of [0, 1, PI]) {
      const [re, im] = dtft(ns, xs, w);
      const dr = 1 - 0.8 * Math.cos(w);
      const di = 0.8 * Math.sin(w);
      const d = dr * dr + di * di;
      near(re, dr / d, 1e-9);
      near(im, -di / d, 1e-9);
    }
  });

  it("DTFS of cos(πn/4) has D₁ = D₇ = ½ over N₀ = 8", () => {
    const D = dtfs(Array.from({ length: 8 }, (_, n) => Math.cos((PI * n) / 4)));
    near(D[1].mag, 0.5);
    near(D[7].mag, 0.5);
    assert.equal(D.filter((d) => d.mag > 1e-9).length, 2);
  });

  it("cos(Ω₀n) is periodic only when Ω₀/2π is rational", () => {
    assert.deepEqual(discretePeriod(PI / 4), { periodic: true, N0: 8, m: 1 });
    assert.deepEqual(discretePeriod((3 * PI) / 5), { periodic: true, N0: 10, m: 3 });
    assert.equal(discretePeriod(1).periodic, false);
  });
});

describe("energy", () => {
  it("Parseval holds for the typed e^(−2t)u(t): energy ¼", () => {
    const x = makeSignal("custom", { expr: "exp(-2t)*u(t)" });
    const ts = linspace(0, 12, 24001);
    near(trapz(ts, ts.map((t) => x(t) ** 2)), 0.25, 1e-3);
  });
});
