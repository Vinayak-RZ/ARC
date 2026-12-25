import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { converterMetrics, currentWave, voltageWave } from "./converter.js";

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
  it("when the current stops, the output follows the textbook formulas for that case", () => {
    // K = 2 L fs / R = 0.02 and D = 0.5: 12 * 2 / (1 + root(1.32)), 12 (1 + root 51) / 2, 12 * 0.5 / root 0.02.
    // tests/unit/test_syllabus_simulators.py compares the same values with a switched circuit.
    const p = { vin: 12, d: 0.5, l: 1e-5, c: 1e-4, fs: 5e4, r: 50 };
    for (const [topology, want] of [["buck", 11.1687], ["boost", 48.8486], ["buck-boost", -42.4264]]) {
      const m = converterMetrics({ ...p, topology });
      assert.equal(m.ccm, false);
      assert.ok(Math.abs(m.Vo - want) < 1e-3, `${topology} ${m.Vo}`);
      const wave = currentWave(m, p.d, 1);
      const area = wave.slice(1).reduce((s, [t, y], i) => s + ((t - wave[i][0]) * (y + wave[i][1])) / 2, 0);
      const fed = topology === "buck" ? area : (m.deltaIl * m.d2) / 2;
      assert.ok(Math.abs(fed - Math.abs(m.Vo) / p.r) < 1e-9, `${topology}: the load gets ${fed}`);
    }
  });
  it("the drawn output voltage has the ripple that is stated, and repeats", () => {
    for (const topology of ["buck", "boost", "buck-boost"]) for (const [l, r] of [[1e-5, 50], [2e-3, 5]]) {
      const p = { topology, vin: 12, d: 0.5, l, c: 1e-4, fs: 5e4, r };
      const m = converterMetrics(p);
      const ys = voltageWave(m, p).map(([, y]) => y);
      const seen = Math.max(...ys) - Math.min(...ys);
      assert.ok(Math.abs(seen / m.deltaVo - 1) < 0.03, `${topology} L=${l}: drawn ${seen}, stated ${m.deltaVo}`);
      assert.ok(Math.abs(ys[0] - ys[240]) < 1e-9);
    }
  });
});
