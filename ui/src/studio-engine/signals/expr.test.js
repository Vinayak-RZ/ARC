// expr_cases.json is checked here and by tests/unit/test_signals_studio_expr.py, so the browser's
// parser and the server's (expr.py) read, evaluate and refuse every case the same way, word for word.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileExpr, exprExtent, exprNames, parseRational, checkVars } from "./expr.js";

const C = JSON.parse(readFileSync(new URL("./expr_cases.json", import.meta.url), "utf8"));
const near = (got, want, msg) => assert.ok(Math.abs(got - want) <= 1e-12 * Math.max(1, Math.abs(want)), `${msg}: got ${got}, want ${want}`);

describe("typed signals agree with expr.py (expr_cases.json)", () => {
  it("evaluates", () => {
    for (const c of C.eval) {
      const r = compileExpr(c.text, c.variable, c.vars ? { vars: c.vars } : {});
      assert.ok(r.fn, `${c.text}: ${r.error}`);
      near(r.fn(c.x), c.want, `${c.text} at ${c.x}`);
    }
  });

  it("keeps impulses apart, with sifting and scaling", () => {
    for (const c of C.impulses) {
      const r = compileExpr(c.text, "t", { impulses: true, vars: c.vars });
      assert.ok(r.fn, `${c.text}: ${r.error}`);
      near(r.fn(c.x), c.want, `${c.text} ordinary part`);
      assert.equal(r.impulses.length, c.impulses.length, c.text);
      r.impulses.forEach((p, i) => {
        near(p.t, c.impulses[i][0], `${c.text} impulse ${i} at`);
        near(p.w, c.impulses[i][1], `${c.text} impulse ${i} weight`);
      });
    }
  });

  it("refuses with the same words and position", () => {
    for (const c of C.errors) {
      const r = compileExpr(c.text, c.variable, { vars: c.vars, impulses: Boolean(c.impulses) });
      assert.equal(r.error, c.error, c.text);
      assert.equal(r.at, c.at, `${c.text} position`);
    }
  });

  it("parses rational H(s) and H(z)", () => {
    for (const c of C.rational) {
      const r = parseRational(c.text, c.variable);
      assert.ok(r.num, `${c.text}: ${r.error}`);
      assert.equal(r.cancelled, c.cancelled, c.text);
      assert.equal(r.num.length, c.num.length, `${c.text} num`);
      assert.equal(r.den.length, c.den.length, `${c.text} den`);
      r.num.forEach((v, i) => near(v, c.num[i], `${c.text} num[${i}]`));
      r.den.forEach((v, i) => near(v, c.den[i], `${c.text} den[${i}]`));
    }
    for (const c of C.rational_errors) {
      const r = parseRational(c.text, c.variable);
      assert.equal(r.error, c.error, c.text);
      assert.equal(r.at, c.at, `${c.text} position`);
    }
  });

  it("finds parameter names", () => {
    for (const c of C.names) assert.deepEqual(exprNames(c.text, c.variable), c.names, c.text);
  });

  it("checks parameter sets", () => {
    assert.equal(checkVars({ a: 1, w0: 2 }), "");
    assert.match(checkVars({ a: 1, b: 2, c: 3, d1: 4, f: 5, g: 6, h: 7 }), /at most 6/);
    assert.match(checkVars({ a: Infinity }), /finite/);
  });

  it("stretches the drawn extent to hold impulses", () => {
    assert.deepEqual(exprExtent("delta(t-2)", { impulses: true }).extent, [1.5, 2.5]);
    const [a, b] = exprExtent("rect(t) + delta(t-3)", { impulses: true }).extent;
    assert.ok(a < -0.4 && b === 3, `${a}, ${b}`);
  });
});
