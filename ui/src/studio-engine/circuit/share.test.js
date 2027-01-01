import assert from "node:assert/strict";
import { test } from "node:test";
import { codeInHash, decodeCircuit, encodeCircuit, shareLink } from "./share.js";

const GRAPH = {
  schema: "arc.circuit.v1",
  nodes: [
    { id: "vin", type: "source_v", refdes: "V1", value: 10, unit: "V", x: 96, y: 112, rot: 90 },
    { id: "r1", type: "resistor", refdes: "R1", value: 4700, unit: "ohm", x: 160, y: 98, rot: 0 },
    { id: "j1", type: "junction", refdes: "j1", value: 0, unit: "", x: 326, y: 175, rot: 0 },
  ],
  edges: [
    { id: "e1", from: "vin.n1", to: "r1.n1" },
    { id: "e2", from: "r1.n2", to: "j1.e" },
  ],
};

test("a circuit survives the trip through a link", () => {
  const out = decodeCircuit(encodeCircuit(GRAPH, "Ω divider", { r1: { label: "Load" } }));
  assert.deepEqual(out.graph, GRAPH);
  assert.equal(out.title, "Ω divider");
  assert.deepEqual(out.labels, { r1: { label: "Load" } });
});

test("a broken or hostile code opens nothing", () => {
  const bad = (rows, wires = []) => Buffer.from(JSON.stringify([1, "", rows, wires])).toString("base64url");
  const part = ["r1", "resistor", "R1", 1, "ohm", 0, 0, 0];
  assert.equal(decodeCircuit(""), null);
  assert.equal(decodeCircuit("not-a-circuit"), null);
  assert.equal(decodeCircuit(bad([["x", "script", "X", 1, "", 0, 0, 0]])), null);
  assert.equal(decodeCircuit(bad([part, part])), null);
  assert.equal(decodeCircuit(bad([part], [["r1.n1", "ghost.n1"]])), null);
  assert.equal(decodeCircuit("A".repeat(20000)), null);
});

test("the link keeps the studio, drops the rest, and can point at the public site", () => {
  const here = "http://127.0.0.1:8765/?view=studio&tab=dcdc&pm=circuit&run=abc";
  assert.equal(shareLink("XY", here), "http://127.0.0.1:8765/?view=studio&tab=dcdc&pm=circuit#c=XY");
  assert.equal(shareLink("XY", here, "https://arc.example/"), "https://arc.example/?view=studio&tab=dcdc&pm=circuit#c=XY");
  assert.equal(codeInHash("#c=XY"), "XY");
  assert.equal(codeInHash("#other"), "");
});
