// Z-transform, DFT and LTI maths against parity.json (the server's Python) and textbook goldens.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dcGainZ, freqS, freqZ, impulseZ, parseDifference, radius, roots, sSystemFromText, tryParse, zSystemFromText } from "./zdomain.js";
import { ltiCtModel, ltiDtModel, ltiSpectra, ltiY } from "./lti.js";
import { dftModel } from "./dft.js";

const P = JSON.parse(readFileSync(new URL("./parity.json", import.meta.url), "utf8"));
const Z = P.zdomain;
const near = (got, want, tol, msg) => assert.ok(Math.abs(got - want) <= tol * Math.max(1, Math.abs(want)), `${msg}: got ${got}, want ${want}`);
const nearAll = (got, want, tol, msg) => {
  assert.equal(got.length, want.length, `${msg}: length`);
  want.forEach((w, i) => (Array.isArray(w) ? nearAll(got[i], w, tol, `${msg}[${i}]`) : near(got[i], w, tol, `${msg}[${i}]`)));
};

describe("Z-transform maths matches the server's (parity.json)", () => {
  it("parses H(z) in z^-1 and finds its poles", () => {
    const s = zSystemFromText("hz", "(1+z^-1)/(1-0.5z^-1+0.06z^-2)");
    for (const k of ["num", "den", "b", "a"]) nearAll(s[k], Z.two_poles[k], 1e-12, k);
    nearAll(roots(s.den), Z.two_poles.poles, 1e-9, "poles");
  });

  it("resonator: radius, h[n] and H(e^jπ/4)", () => {
    const s = zSystemFromText("hz", "1/(1-1.2728z^-1+0.81z^-2)");
    near(radius(roots(s.den)), Z.resonator.radius, 1e-9, "radius");
    nearAll(impulseZ(s.b, s.a, 6), Z.resonator.h, 1e-12, "h");
    nearAll(freqZ(s.b, s.a, Math.PI / 4), Z.resonator.H_pi_4, 1e-12, "H");
  });

  it("difference equations, quartic roots, H(s) and the DFT", () => {
    const { b, a } = parseDifference("y[n] - 0.9y[n-1] = (x[n] + x[n-1])/2");
    nearAll(b, Z.diff.b, 1e-12, "b");
    nearAll(a, Z.diff.a, 1e-12, "a");
    nearAll(roots([1, 2, 3, 4, 5]), Z.quartic_roots, 1e-9, "quartic");
    const s = sSystemFromText("4/(s^2+2s+4)");
    nearAll(s.b, Z.s_system.b, 1e-12, "s b");
    near(s.gain, Z.s_system.gain, 1e-12, "s gain");
    nearAll(freqS(s.num, s.den, 2), Z.s_system.H_j2, 1e-12, "H(j2)");
    const d = dftModel("0.8^n*u(n)", 8, 32);
    nearAll(d.mags.slice(0, 4), Z.dft_exp_8_of_32.mags, 1e-9, "|X[k]|");
    assert.equal(d.k, Z.dft_exp_8_of_32.k);
  });

  it("LTI outputs in time and frequency", () => {
    const cases = {
      pulse_rc: { system: "hs", x: "u(t)-u(t-2)", hs: "1/(s+1)", t: 1, w: 1 },
      second_order: { system: "hs", x: "u(t)", hs: "4/(s^2+2s+4)", t: 2, w: 2 },
      exp_exp: { system: "h", x: "exp(-t)*u(t)", h: "exp(-2t)*u(t)", t: 1, w: 1 },
    };
    for (const [name, p] of Object.entries(cases)) {
      const md = ltiCtModel(p);
      assert.equal(md.m, P.lti[name].m, `${name} m`);
      near(ltiY(md, Math.floor(p.t * md.m + 0.5)), P.lti[name].y, 1e-9, `${name} y`);
      const { X, H } = ltiSpectra(md, p.w);
      nearAll(X, P.lti[name].X, 1e-9, `${name} X`);
      nearAll(H, P.lti[name].H, 1e-9, `${name} H`);
    }
    nearAll(ltiDtModel({ diff_eq: "y[n] = 0.5y[n-1] + x[n]", xn: "u(n)", n1: 10 }).y, P.lti.diff_step, 1e-12, "diff step");
  });
});

describe("textbook goldens", () => {
  it("0.8ⁿu[n] ↔ 1/(1 − 0.8e^(−jΩ))", () => {
    const s = zSystemFromText("hz", "1/(1-0.8z^-1)");
    impulseZ(s.b, s.a, 10).forEach((h, n) => near(h, 0.8 ** n, 1e-12, `h[${n}]`));
    const W = 1.1;
    const want = 1 / Math.hypot(1 - 0.8 * Math.cos(W), 0.8 * Math.sin(W));
    near(Math.hypot(...freqZ(s.b, s.a, W)), want, 1e-12, "|H|");
    near(dcGainZ(s.b, s.a), 5, 1e-12, "H(1)");
  });

  it("the same system typed as a difference equation", () => {
    const s = zSystemFromText("diff", "y[n] = 0.8y[n-1] + x[n]");
    assert.deepEqual(roots(s.den), [[0.8, 0]]);
  });

  it("step into 1/(s+1) gives 1 − e^(−t)", () => {
    const md = ltiCtModel({ system: "hs", x: "u(t)", hs: "1/(s+1)" });
    near(ltiY(md, md.m), 1 - Math.exp(-1), 1e-4, "y(1)");
  });

  it("refuses with the same messages as the server", () => {
    assert.match(tryParse(zSystemFromText, "hz", "z^2/(z-1)").error, /2 zeros but 1 poles/);
    assert.match(tryParse(zSystemFromText, "hz", "z^0.5").error, /whole numbers/);
    assert.match(tryParse(zSystemFromText, "diff", "y[n]=x[n+1]").error, /future inputs/);
    assert.match(tryParse(zSystemFromText, "diff", "y[n]=x[n]+1").error, /constant term/);
  });
});
