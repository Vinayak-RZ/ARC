import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { converterMetrics } from "./converter.js";

describe("converter", () => {
  it("buck", () => {
    const r = converterMetrics({ topology: "buck", vin: 12, d: 0.5, l: 100e-6, c: 47e-6, fs: 100e3, r: 5 });
    assert.equal(r.Vo, 6);
  });
  it("boost", () => {
    const r = converterMetrics({ topology: "boost", vin: 12, d: 0.5, l: 100e-6, c: 47e-6, fs: 100e3, r: 10 });
    assert.equal(r.Vo, 24);
  });
  it("buck-boost", () => {
    const r = converterMetrics({ topology: "buck-boost", vin: 12, d: 0.6, l: 100e-6, c: 47e-6, fs: 100e3, r: 10 });
    assert.ok(Math.abs(r.Vo - -18) < 1e-9, String(r.Vo));
  });
  it("critical inductance: the inductor current just reaches zero", () => {
    // At the boundary the mean inductor current is half the ripple. For 12 V, D = 0.25, 10 ohm, 50 kHz:
    // buck Io = 0.3 A, L = (12 - 3) 0.25 / (50e3 * 0.6) = 75 uH.
    const p = { vin: 12, d: 0.25, l: 1, c: 1e-4, fs: 50e3, r: 10 };
    for (const [topology, want] of [["buck", 75e-6], ["boost", 14.0625e-6], ["buck-boost", 56.25e-6]]) {
      const { Lcrit } = converterMetrics({ ...p, topology });
      assert.ok(Math.abs(Lcrit - want) < 1e-12, `${topology} ${Lcrit}`);
      const edge = converterMetrics({ ...p, topology, l: Lcrit });
      const mean = Math.abs(edge.Vo) / p.r / (topology === "buck" ? 1 : 1 - p.d);
      assert.ok(Math.abs(edge.deltaIl / 2 - mean) < 1e-9, `${topology} ${edge.deltaIl} ${mean}`);
    }
  });
});
