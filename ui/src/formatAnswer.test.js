import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { answerPartsFromRow, buildAnswerRows, runHeadline, findThe } from "./formatAnswer.js";

describe("answerPartsFromRow", () => {
  it("formats Vo with volts", () => {
    const p = answerPartsFromRow("Vo", 396.3);
    assert.equal(p.name, "Vo");
    assert.equal(p.value, "396.30");
    assert.equal(p.unit, "V");
    assert.equal(p.display, "Vo = 396.30 V");
  });

  it("formats relay time with seconds", () => {
    const p = answerPartsFromRow("Relay time t", 2.971, 3);
    assert.equal(p.unit, "s");
    assert.equal(p.display, "Relay time t = 2.971 s");
  });
});

describe("runHeadline", () => {
  it("returns single-line headline for rectifier", () => {
    assert.strictEqual(
      runHeadline({ recipe_id: "rectifier-3ph-study", value: 396.3, title: "Rectifier" }, {}),
      "Vo = 396.30 V",
    );
  });
});

describe("buildAnswerRows", () => {
  it("uses recipe-specific quantity labels", () => {
    const { rows } = buildAnswerRows(
      { recipe_id: "rectifier-3ph-study", value: 396.29, unchecked: false },
      { title: "Three-phase rectifier" },
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, "Vo");
    assert.equal(rows[0].unit, "V");
    assert.match(rows[0].display, /^Vo = /);
  });

  it("shows no-overshoot RLC headline from transient", () => {
    const display = runHeadline(
      { recipe_id: "simulate-circuit", value: 11.63, unchecked: false },
      {
        problem: { kind: "series_rlc", vin: 10 },
        circuit_derive: { value: 10 },
        rlc_transient: { overshoot_pct: 0, settling_2pct_entry_s: 0.00583, Vc_peak_V: 10 },
      },
    );
    assert.match(display, /No overshoot/);
    assert.match(display, /10\.00 V/);
    assert.match(display, /5\.83 ms/);
  });

  it("omits numeric row when lab needs review", () => {
    const { rows } = buildAnswerRows(
      { recipe_id: "simulate-circuit", value: 11.963, unchecked: false },
      { lab_verify: { needs_review: true, derived: 11.963, simulated: 11.63 } },
    );
    assert.equal(rows.length, 0);
  });

  it("formats IDMT headline", () => {
    const { rows } = buildAnswerRows(
      { recipe_id: "idmt-relay-study", value: 2.971, unchecked: false },
      { title: "IDMT relay time" },
    );
    assert.equal(rows[0].name, "Relay time t");
    assert.equal(rows[0].unit, "s");
  });
});

describe("answers that carry their own name and unit", () => {
  const show = (value, quantity, unit) => runHeadline({ recipe_id: "x", value, quantity, unit }, {});
  it("uses them, and never guesses from words", () => {
    assert.equal(show(12, "Peak current", "A"), "Peak current = 12.00 A");
    assert.equal(answerPartsFromRow("Peak current", 12).unit, "");
    assert.equal(answerPartsFromRow("Settling time constant", 3).unit, "");
  });
  it("never rounds a small answer to zero", () => {
    assert.equal(show(0.0012, "Current", "A"), "Current = 1.20 mA");
    assert.equal(show(8.79e-9, "Capacitance", "F/km"), "Capacitance = 8.79 nF/km");
    assert.equal(show(-0.0595238, "Frequency change", "Hz"), "Frequency change = -0.05952 Hz");
    assert.equal(show(0.002, "Gain", ""), "Gain = 0.002");
    assert.equal(show(0, "Error", ""), "Error = 0");
  });
  it("shortens large ones", () => {
    assert.equal(show(2.5e9, "Rate of rise", "V/s"), "Rate of rise = 2.50 GV/s");
    assert.equal(show(1450, "Speed", "rpm"), "Speed = 1450.00 rpm");
  });
});

describe("a question asks for its answer in a sentence", () => {
  it("whether the answer has a name, a symbol or is a count", () => {
    assert.equal(findThe("Average output voltage"), "Find the average output voltage");
    assert.equal(findThe("Gain"), "Find the gain");
    assert.equal(findThe("Size of Y₂₂, per unit"), "Find the size of Y₂₂, per unit");
    assert.equal(findThe("Kp"), "Find Kp");
    assert.equal(findThe("f(t)"), "Find f(t)");
    assert.equal(findThe("Poles in the right half plane"), "How many poles are in the right half plane?");
  });
});
