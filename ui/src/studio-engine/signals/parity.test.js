// The browser's maths against parity.json, the values the server's Python port computes
// (src/electrical_engineer/signals_studio/parity.py). The same file is checked on the Python side,
// so agents (server readouts) and students (these functions) see the same numbers.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makePeriodic, makeSignal, transformOf, signalImpulses, periodicImpulses, unitImpulses, support } from "./library.js";
import { convDT, convGrids, overlapAt, impulseTerms } from "./convolve.js";
import { aliasOf, seriesCoeffs, addSeriesImpulses, numericTransform, impulseTransform } from "./fourier.js";
import { impulseAt, stepAt } from "./laplace.js";
import { practicalFilter } from "./filters.js";
import { dtfs } from "./discrete.js";
import { exprExtent, exprFn } from "./expr.js";

const P = JSON.parse(readFileSync(new URL("./parity.json", import.meta.url), "utf8"));

const near = (got, want, tol, msg) =>
  assert.ok(Math.abs(got - want) <= tol * Math.max(1, Math.abs(want)), `${msg}: got ${got}, want ${want}`);

const RECT = { shape: "rect", amp: 1, width: 1, shift: 0, reverse: false };
const EXP = { shape: "exp", amp: 1, width: 1, shift: 0, reverse: false };
const typed = (expr) => ({ shape: "custom", amp: 1, width: 1, shift: 0, reverse: false, expr });

function conv(xs, hs, t) {
  const { taus } = convGrids(xs, hs);
  return overlapAt(makeSignal(xs.shape, xs), makeSignal(hs.shape, hs), t, taus).area;
}

function series(wave, T, N, extra = {}) {
  const x = makePeriodic(wave, { T, ...extra });
  const c = seriesCoeffs(x, T, N, wave === "custom" ? Math.max(8192, 64 * N) : undefined);
  return { a0: c.a0, c1: c.harmonics[0].amp, c3: c.harmonics[2].amp };
}

function expand(roots, kind) {
  return roots.filter((r) => r.kind === kind).flatMap((r) => (r.im > 0 ? [[r.re, r.im], [r.re, -r.im]] : [[r.re, 0]]));
}

function lap(roots, gain) {
  const sys = { poles: expand(roots, "pole"), zeros: expand(roots, "zero"), gain };
  return { h1: impulseAt(sys, 1), step2: stepAt(sys, 2) };
}

describe("browser maths matches the server's (parity.json)", () => {
  it("continuous convolution", () => {
    near(conv(RECT, EXP, 0.5), P.conv_ct.rect_exp_t0_5, 1e-9, "rect * exp at 0.5");
    near(conv(RECT, RECT, 0), P.conv_ct.rect_rect_t0, 1e-9, "rect * rect at 0");
    near(conv(typed("exp(-t)*u(t)"), typed("exp(-2t)*u(t)"), 1), P.conv_ct.exp_t_exp_2t_t1, 1e-6, "typed exps at 1");
  });

  it("discrete convolution", () => {
    assert.deepEqual(convDT([1, 2, 3], [1, 1, 1]).y, P.conv_dt);
  });

  it("Fourier series coefficients", () => {
    const cases = {
      square: series("square", 1, 5),
      triangle: series("triangle", 1, 5),
      sawtooth: series("sawtooth", 2, 5),
      half_rect_sine: series("half_rect_sine", 1, 5),
      pulse_train_quarter: series("pulse_train", 1, 5, { duty: 0.25 }),
      custom_exp_pi: series("custom", Math.PI, 5, { expr: "exp(-t/2)" }),
    };
    for (const [name, got] of Object.entries(cases)) {
      for (const k of ["a0", "c1", "c3"]) near(got[k], P.series[name][k], 1e-9, `${name}.${k}`);
    }
  });

  it("Laplace impulse and step responses", () => {
    const got = {
      rlc: lap([{ kind: "pole", re: -0.5, im: 0.866 }], 1),
      lead: lap([{ kind: "zero", re: -1, im: 0 }, { kind: "pole", re: -4, im: 0 }], 4),
      damped: lap([{ kind: "zero", re: -1, im: 0 }, { kind: "pole", re: -1, im: 2 }], 1),
    };
    for (const [name, g] of Object.entries(got)) {
      near(g.h1, P.laplace[name].h1, 1e-9, `${name} h(1)`);
      near(g.step2, P.laplace[name].step2, 1e-9, `${name} step(2)`);
    }
  });

  it("aliasing", () => {
    near(aliasOf(3, 4).aliasHz, P.alias["3_at_4"], 1e-12, "3 Hz at 4 Hz");
    near(aliasOf(7, 10).aliasHz, P.alias["7_at_10"], 1e-12, "7 Hz at 10 Hz");
    near(aliasOf(2, 10).aliasHz, P.alias["2_at_10"], 1e-12, "2 Hz at 10 Hz");
  });

  it("DTFS of a periodic pulse", () => {
    const { fn } = exprFn("u(n)-u(n-3)", "n");
    const period = Array.from({ length: 8 }, (_, n) => fn(n));
    dtfs(period).forEach((d, r) => near(d.mag, P.dtfs_pulse_3_of_8[r], 1e-9, `|D_${r}|`));
  });

  it("closed-form Fourier transforms", () => {
    const rect = transformOf("rect", { ...RECT, width: 2, shift: 0.5 });
    const exp = transformOf("exp", { ...EXP, width: 0.5 });
    P.transform.f.forEach((f, i) => {
      near(Math.hypot(...rect(f)), P.transform.rect_w2_shift[i], 1e-9, `|X_rect(${f})|`);
      near(Math.hypot(...exp(f)), P.transform.exp_a2[i], 1e-9, `|X_exp(${f})|`);
    });
  });

  it("practical filter gain", () => {
    for (const taper of ["rect", "hamming"]) {
      const { H } = practicalFilter({ type: "lowpass", W: 1, f0: 3, td: 0, L: 8, taper });
      P.filters.f.forEach((f, i) => near(Math.hypot(...H(f)), P.filters[`lowpass_${taper}`][i], 1e-9, `${taper} |H(${f})|`));
    }
  });

  it("typed-signal extent", () => {
    const [a, b] = exprExtent("exp(-2t)*u(t)").extent;
    near(a, P.extent_exp_2t[0], 1e-9, "extent lo");
    near(b, P.extent_exp_2t[1], 1e-9, "extent hi");
  });
});

// Expression-language additions: parameters, impulses and piecewise, in the views' own maths.
describe("typed signals with parameters and impulses match the server's", () => {
  const T = P.typed;
  const convImp = (xs, hs, t) => {
    const x = makeSignal(xs.shape, xs);
    const h = makeSignal(hs.shape, hs);
    return conv(xs, hs, t) + impulseTerms(x, h, signalImpulses(xs.shape, xs), signalImpulses(hs.shape, hs)).terms(t);
  };
  const seriesTyped = (expr, period, N, vars) => {
    const x = makePeriodic("custom", { T: period, expr, vars });
    const c = addSeriesImpulses(seriesCoeffs(x, period, N, Math.max(8192, 64 * N)), periodicImpulses(expr, { amp: 1, T: period, vars }), period);
    return { a0: c.a0, c1: c.harmonics[0].amp, c3: c.harmonics[2].amp };
  };
  // The view's G for a typed signal: numeric transform of the unit g plus its impulses, then scaled.
  const typedX = (sig) => {
    const unit = { ...sig, amp: 1, width: 1, shift: 0, reverse: false };
    const [a, b] = support("custom", unit);
    const num = numericTransform(makeSignal("custom", unit), a - 0.05 * (b - a), b + 0.05 * (b - a), 2001);
    const exact = impulseTransform(unitImpulses(sig.expr, sig.vars));
    return (f) => {
      const u = sig.width * f;
      const [p, q] = num(u);
      const [r, s] = exact(u);
      const ph = -2 * Math.PI * f * sig.shift;
      const re = sig.amp * sig.width * ((p + r) * Math.cos(ph) - (q + s) * Math.sin(ph));
      const im = sig.amp * sig.width * ((p + r) * Math.sin(ph) + (q + s) * Math.cos(ph));
      return Math.hypot(re, im);
    };
  };

  it("convolution with impulses and parameters", () => {
    near(convImp(RECT, typed("delta(t-1)"), 1), T.conv_rect_delta_shift_t1, 1e-9, "rect * δ(t−1) at 1");
    near(convImp(RECT, typed("delta(t-1)"), 0.7), T.conv_rect_delta_shift_t0_7, 1e-9, "rect * δ(t−1) at 0.7");
    near(conv({ ...typed("exp(-a t)*u(t)"), vars: { a: 2 } }, RECT, 1), T.conv_param_exp_t1, 1e-9, "e^(−at)u(t) * rect");
  });

  it("Fourier series of an impulse train, a parameter and a piecewise wave", () => {
    const got = {
      series_impulse_train: seriesTyped("delta(t)", 1, 5, {}),
      series_param_ramp: seriesTyped("k*t", 2, 5, { k: 0.5 }),
      series_pw: seriesTyped("pw(t<0.5, 1, 0)", 1, 5, {}),
    };
    for (const [name, g] of Object.entries(got)) for (const k of ["a0", "c1", "c3"]) near(g[k], T[name][k], 1e-9, `${name}.${k}`);
  });

  it("transforms with impulses", () => {
    const a = typedX(typed("delta(t) - exp(-t)*u(t)"));
    const b = typedX({ ...typed("2*delta(t-1)"), width: 0.5, shift: 0.25 });
    T.transform_f.forEach((f, i) => {
      near(a(f), T.transform_delta_minus_exp[i], 1e-9, `|X(${f})| of δ − e^(−t)u(t)`);
      near(b(f), T.transform_delta_shifted_scaled[i], 1e-9, `|X(${f})| of 2δ(2(t−0.25)−1)`);
    });
    const [lo, hi] = exprExtent("rect(t) + delta(t-3)", { impulses: true }).extent;
    near(lo, T.extent_rect_delta_3[0], 1e-12, "extent lo");
    near(hi, T.extent_rect_delta_3[1], 1e-12, "extent hi");
  });
});
