import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseNumber } from "./parseNumber.js";

describe("parseNumber", () => {
  it("reads plain numbers", () => {
    assert.equal(parseNumber("4"), 4);
    assert.equal(parseNumber(" -0.25 "), -0.25);
    assert.equal(parseNumber(".5"), 0.5);
    assert.equal(parseNumber("1e-3"), 0.001);
    assert.equal(parseNumber("2.5E+2"), 250);
    assert.equal(parseNumber("−3"), -3);
  });

  it("reads the arithmetic a course example needs", () => {
    assert.equal(parseNumber("10/(2*pi)"), 10 / (2 * Math.PI));
    assert.equal(parseNumber("10/(2π)"), 10 / (2 * Math.PI));
    assert.equal(parseNumber("2pi"), 2 * Math.PI);
    assert.equal(parseNumber("1/5"), 0.2);
    assert.equal(parseNumber("2^3"), 8);
    assert.equal(parseNumber("-2^2"), -4);
    assert.equal(parseNumber("3(1+2)"), 9);
    assert.equal(parseNumber("1 - 2 - 3"), -4);
    assert.equal(parseNumber("8/2/2"), 2);
  });

  it("rejects anything else", () => {
    for (const bad of ["", "abc", "1/0", "2+", "(1", "1)", "alert(1)", "Math.PI", "1,5", "0x10"]) {
      assert.ok(Number.isNaN(parseNumber(bad)), bad);
    }
  });
});
