// The browser's maths against parity.json, the values the server's Python port computes
// (src/electrical_engineer/signals_studio/parity.py). The same file is checked on the Python side,
// so agents (server readouts) and students (these functions) see the same numbers.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makePeriodic, makeSignal, transformOf, signalImpulses, periodicImpulses, unitImpulses, support } from "./library.js";
import { convDT, convGrids, overlapAt, sequenceFromFormula, impulseTerms } from "./convolve.js";
import { aliasOf, seriesCoeffs, addSeriesImpulses, numericTransform, impulseTransform } from "./fourier.js";
import { impulseAt, stepAt } from "./laplace.js";
import { analogDesign, analogImpulse, analogOutput, analogWindow, groupDelay, idealOutput, practicalFilter, trapzSq, zpkAt } from "./filters.js";
import { dtft, filterOutput, pieces, transform } from "./exact.js";
import { ltiCtModel, ltiSpectra, ltiY } from "./lti.js";
import { dtfs } from "./discrete.js";
import { exprExtent, exprFn } from "./expr.js";
import { bandwidthOf, laplaceOf, parseH, pfe, pfeAt } from "./sdomain.js";
import { convolveAt, responseSystem, typedFn } from "./laplace.js";
import { tonesSampling, typedSampling } from "./sampling.js";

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

// Same specs and input as ANALOG / ANALOG_INPUT in parity.py.
const DEF = { type: "lowpass", W: 1, f0: 3, order: 4, ripple_db: 1, by: "fc", Q: 0.707, R_ohm: 100, L_henry: 0.01, C_farad: 1e-6 };
const SPECS = {
  butter_lp4: { design: "butterworth", type: "lowpass", order: 4 },
  butter_hp3: { design: "butterworth", type: "highpass", order: 3 },
  butter_bp2: { design: "butterworth", type: "bandpass", order: 2, f0: 3, W: 1 },
  cheby_lp5: { design: "chebyshev1", type: "lowpass", order: 5, ripple_db: 0.5 },
  cheby_hp4: { design: "chebyshev1", type: "highpass", order: 4, ripple_db: 2 },
  rc_lp_parts: { design: "rc", type: "lowpass", by: "parts", R_ohm: 1000, C_farad: 159e-6 },
  rlc_bp_q5: { design: "rlc", type: "bandpass", by: "fc", f0: 3, Q: 5 },
  rlc_lp_critical: { design: "rlc", type: "lowpass", by: "fc", W: 1, Q: 0.5 },
};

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

  it("practical analog filters: |H|, group delay, h(t) and the output to a typed input", () => {
    const input = "(u(t)-u(t-2))*(1+0.5*sin(3t))";
    const x = makeSignal("custom", { expr: input });
    for (const [name, spec] of Object.entries(SPECS)) {
      const want = P.analog[name];
      const sys = analogDesign({ ...DEF, ...spec });
      near(sys.fRef, want.f_ref, 1e-12, `${name} f_ref`);
      P.analog_f.forEach((f, i) => {
        near(Math.hypot(...zpkAt(sys, f)), want.mag[i], 1e-9, `${name} |H(${f})|`);
        near(groupDelay(sys, f), want.gd[i], 1e-9, `${name} τ(${f})`);
      });
      [0.1, 0.5, 1.3].forEach((t, i) => near(analogImpulse(sys, t), want.h[i], 1e-7, `${name} h(${t})`));
      const ts = analogWindow(sys, exprExtent(input).extent);
      near(ts[0], want.t0, 1e-12, `${name} t0`);
      near(ts[ts.length - 1], want.t1, 1e-12, `${name} t1`);
      const y = analogOutput(sys, ts, ts.map(x));
      near(Math.max(...y.map(Math.abs)), want.y_peak, 1e-8, `${name} peak`);
      near(trapzSq(ts, y), want.y_energy, 1e-8, `${name} energy`);
      [500, 1500, 3000].forEach((k, i) => near(y[k], want.y_at[i], 1e-8, `${name} y[${k}]`));
    }
  });

  it("signals that never end: transforms, LTI outputs, and a filter's peak and energy over all time", () => {
    const E = P.endless;
    const close = (got, want, what) => got.forEach((v, i) => near(v, want[i], 1e-9 * Math.max(1, Math.abs(want[i])), what));
    for (const [x, want] of Object.entries(E.ft)) close(transform(pieces(x), E.w), want, `X of ${x}`);
    for (const [x, want] of Object.entries(E.dtft)) close(dtft(pieces(x, "n"), exprFn(x, "n").fn, -5, 30, E.omega), want, `DTFT of ${x}`);
    const LTI = {
      step_late: { system: "hs", x: "u(t)", hs: "1/(s+1)", t: 25, w: 0.5 },
      integrator: { system: "hs", x: "u(t)", hs: "1/s", t: 30, w: 1 },
      integrator_far: { system: "hs", x: "u(t)", hs: "1/s", t: 100, w: 1 },
      step_step: { system: "h", x: "u(t)", h: "u(t)", t: 25, w: 1 },
      always_on: { system: "hs", x: "cos(t)", hs: "1/(s+1)", t: 5, w: 2 },
      no_formula: { system: "h", x: "gauss(t)", h: "exp(-0.02t)*u(t)", t: 10, w: 1 },
    };
    for (const [name, p] of Object.entries(LTI)) {
      const md = ltiCtModel(p);
      const { X, H } = ltiSpectra(md, p.w);
      close([ltiY(md, Math.floor(p.t * md.m + 0.5)), Math.hypot(...X), Math.hypot(...H)], [E.lti[name].y, E.lti[name].X, E.lti[name].H], name);
    }
    for (const [name, cases] of Object.entries(E.out)) {
      const sys = analogDesign({ ...DEF, ...SPECS[name] });
      for (const [x, want] of Object.entries(cases)) {
        const out = filterOutput(sys, pieces(x));
        for (const k of ["peak", "energy"]) {
          if (want[k] === "inf") assert.equal(out[k](), Infinity, `${name} ${k} for ${x}`);
          else near(out[k](), want[k], 1e-7 * Math.max(1, want[k]), `${name} ${k} for ${x}`);
        }
        close([0.3, 1.7, 12].map(out.at), want.at, `${name} y(t) for ${x}`);
      }
    }
  });

  it("typed input through the windowed ideal filter", () => {
    const x = makeSignal("custom", { expr: "u(t)-u(t-2)" });
    const extent = exprExtent("u(t)-u(t-2)").extent;
    for (const [name, type, taper] of [["lowpass_rect", "lowpass", "rect"], ["highpass_hamming", "highpass", "hamming"]]) {
      const out = idealOutput({ type, W: 1, f0: 3, td: 4, L: 8, taper }, x, extent);
      const want = P.ideal_out[name];
      assert.equal(out.y.length, want.n, `${name} samples`);
      near(out.ty[0], want.t0, 1e-12, `${name} t0`);
      near(Math.max(...out.y.map(Math.abs)), want.y_peak, 1e-9, `${name} peak`);
      near(trapzSq(out.ty, out.y), want.y_energy, 1e-9, `${name} energy`);
    }
  });

  it("sequences typed as formulas in n", () => {
    const got = {
      exp_0_8: sequenceFromFormula("0.8^n*u(n)", -3, 10),
      pulse_5: sequenceFromFormula("u(n)-u(n-5)", -4, 12),
      delta_avg: sequenceFromFormula("0.5*(delta(n)+delta(n-1))", -2, 6),
      zero: sequenceFromFormula("0*n", 2, 9),
    };
    for (const [name, { values, start }] of Object.entries(got)) {
      const [wv, ws] = P.seq_formula[name];
      assert.equal(start, ws, `${name} start`);
      assert.equal(values.length, wv.length, `${name} length`);
      values.forEach((v, i) => near(v, wv[i], 1e-12, `${name}[${i}]`));
    }
  });

  it("typed H(s): polynomials, poles, partial fractions", () => {
    for (const [text, want] of Object.entries(P.typed_h)) {
      const h = parseH(text);
      for (const k of ["num", "den"]) {
        assert.equal(h[k].length, want[k].length, `${text} ${k}`);
        h[k].forEach((v, i) => near(v, want[k][i], 1e-12, `${text} ${k}[${i}]`));
      }
      near(h.gain, want.gain, 1e-12, `${text} gain`);
      const poles = [...h.poles].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      poles.forEach((p, i) => {
        near(p[0], want.poles[i][0], 1e-8, `${text} pole ${i} re`);
        near(p[1], want.poles[i][1], 1e-8, `${text} pole ${i} im`);
      });
      const { terms, direct } = pfe(h.num, h.poles);
      const mags = terms.map(({ c }) => Math.hypot(...c)).sort((a, b) => b - a);
      mags.forEach((m, i) => near(m, want.residue_mags[i], 1e-7, `${text} |r${i}|`));
      near(direct, want.direct, 1e-12, `${text} direct`);
      near(pfeAt(terms, 1), want.h1, 1e-7, `${text} h(1)`);
    }
  });

  it("typed x(t) to X(s)", () => {
    for (const [text, want] of Object.entries(P.laplace_of)) {
      const X = laplaceOf(text);
      assert.ok(X.ok, `${text}: ${X.reason}`);
      for (const k of ["num", "den"]) {
        assert.equal(X[k].length, want[k].length, `${text} ${k}`);
        X[k].forEach((v, i) => near(v, want[k][i], 1e-12, `${text} ${k}[${i}]`));
      }
    }
  });

  it("responses to typed inputs", () => {
    const y = (H, x, t) => {
      const h = parseH(H);
      const sys = responseSystem({ input: "typed", x }, h.num, h.poles);
      return sys.exact ? pfeAt(sys.terms, t) : convolveAt(sys.terms, sys.direct, typedFn(x), t);
    };
    near(y("1/(s+2)", "exp(-t)*u(t)", 1), P.response.exp_into_1_over_s2, 1e-9, "e^-t into 1/(s+2)");
    near(y("1/(s+1)", "cos(2t)*u(t)", 2), P.response.cos2t_into_1_over_s1, 1e-9, "cos 2t into 1/(s+1)");
    near(y("1/(s+1)", "rect(t-1)", 1.5), P.response.rect_into_1_over_s1, 1e-9, "rect into 1/(s+1)");
  });

  it("band edges read from the formula", () => {
    for (const [text, B] of Object.entries(P.bandwidth)) {
      const got = bandwidthOf(text);
      if (B === null) assert.equal(got.limited, false, text);
      else near(got.B, B, 1e-12, text);
    }
  });

  it("sampling a typed signal and a sum of tones", () => {
    const cases = {
      exp_abs_4: typedSampling({ expr: "exp(-abs(t))", fs: 4 }),
      sinc2_2t_3: typedSampling({ expr: "sinc(2t)^2", fs: 3 }),
      exp_abs_4_zoh_aa: typedSampling({ expr: "exp(-abs(t))", fs: 4, recon: "zoh", anti_alias: true }),
    };
    for (const [name, got] of Object.entries(cases)) {
      near(got.band, P.typed_sampling[name].band, 1e-9, `${name} band`);
      near(got.err, P.typed_sampling[name].err, 1e-7, `${name} err`);
    }
    const tones = [{ f: 1, amp: 1 }, { f: 3, amp: 0.5 }];
    near(tonesSampling({ tones, fs: 4 }).err, P.tones.err_1_3_at_4, 1e-9, "tones at 4");
    near(tonesSampling({ tones, fs: 10, recon: "foh" }).err, P.tones.err_1_3_at_10_foh, 1e-9, "tones at 10, foh");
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
