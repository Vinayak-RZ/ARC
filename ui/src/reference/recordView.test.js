import test from "node:test";
import assert from "node:assert/strict";
import { fieldName, recordView, safeUrl, sourceLine } from "./recordView.js";

test("field names become words with a unit", () => {
  assert.deepEqual(fieldName("r_dc_ohm_per_km_20c"), { label: "DC resistance at 20 °C", unit: "Ω/km" });
  assert.deepEqual(fieldName("some_new_field"), { label: "Some new field", unit: "" });
  assert.equal(fieldName("k").label, "k");
});

test("single values keep their notes, and Arc's own fields stay out", () => {
  const v = recordView({ values: { f_min_hz: 49.9, engine: "x" }, value_conditions: { f_min_hz: "normal running" } });
  assert.deepEqual(v.rows, [{ key: "f_min_hz", label: "Lowest allowed", unit: "Hz", value: "49.9", note: "normal running" }]);
  assert.equal(v.tables.length, 0);
});

test("wire sizes run from thin to thick, with every value beside its own size", () => {
  const { rows } = recordView({ values: { ampacity_by_size: { 1: 145, 14: 25, 250: 290, "4/0": 260, "1/0": 170, 12: 30 } } }).tables[0];
  assert.deepEqual(rows, [["14", "25"], ["12", "30"], ["1", "145"], ["1/0", "170"], ["4/0", "260"], ["250", "290"]]);
});

test("lists of ranges drop the limits their label already gives", () => {
  const t = recordView({ values: { ambient_bands: [{ label: "10 or less", ambient_c_max: 10, factor_90: 1.15 }, { label: "11 to 15", ambient_c_min: 11, ambient_c_max: 15, factor_90: 1.12 }] } }).tables[0];
  assert.deepEqual(t.columns.map((c) => c.label), ["Air temperature", "90 °C wire"]);
  assert.deepEqual(t.rows[1], ["11 to 15", "1.12"]);
});

test("sources read as a line, and only web links are clickable", () => {
  assert.equal(sourceLine({ title: "IEC 60076-1", edition: "2011", clause: "" }), "IEC 60076-1, 2011");
  assert.equal(sourceLine({ title: "IS 398 (Part II) 1996", edition: "1996", clause: "Zebra row" }), "IS 398 (Part II) 1996, Zebra row");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("https://x.org"), "https://x.org");
});
