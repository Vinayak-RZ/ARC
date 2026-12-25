import test from "node:test";
import assert from "node:assert/strict";
import { PART_FIELDS, PE_RAIL_FIELDS, defaultsFor, studyBody } from "./syllabusFields.js";
import { RECT_PRESETS } from "./powerGraphs.js";

test("the drawing's values reach the model, and the rest comes from the boxes", () => {
  const body = studyBody("dcdc", { ...defaultsFor("dcdc"), duty: "0.25" }, [{ type: "source_v", value: 24 }, { type: "resistor", value: 5 }, { type: "junction", value: 0 }]);
  assert.equal(body.vin, 24);
  assert.equal(body.r_ohm, 5);
  assert.equal(body.duty, 0.25);
  assert.equal(body.l_h, 0.0001); // no inductor on this drawing
  assert.equal(body.topology, "buck");
});

test("every part field has a box", () => {
  for (const [kind, fields] of Object.entries(PART_FIELDS)) for (const key of Object.keys(fields)) assert.ok(PE_RAIL_FIELDS[kind].includes(key), `${kind} ${key}`);
});

test("a rectifier is drawn with the devices it has: a full converter has no diodes", () => {
  const parts = Object.fromEntries(RECT_PRESETS.map(([id, , graph]) => [id, graph.nodes.map((n) => n.refdes).filter((r) => /^[TD]\d?$/.test(r)).sort().join(" ")]));
  assert.deepEqual(parts, { hw1: "T", semi1: "D1 D2 T1 T2", full1: "T1 T2 T3 T4", hw3: "T1 T2 T3", semi3: "D1 D2 D3 T1 T2 T3", full3: "T1 T2 T3 T4 T5 T6" });
});
