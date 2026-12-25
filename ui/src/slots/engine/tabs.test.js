import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hasDrawing, hasFigures, waitsForYou } from "./tabs.js";

const curve = { kind: "waveform", series: [] };
const circuit = { kind: "schematic", components: [] };

describe("tabs of a solved problem", () => {
  it("offers Figures only with a curve or a figure file", () => {
    assert.equal(hasFigures(null), false);
    assert.equal(hasFigures({ diagram: { panels: [circuit] }, figure_files: [] }), false);
    assert.equal(hasFigures({ diagram: { panels: [circuit, curve] } }), true);
    assert.equal(hasFigures({ diagram: {}, figure_files: ["bode.png"] }), true);
  });

  it("offers Diagram only with a drawing, a circuit, or a circuit to confirm", () => {
    assert.equal(hasDrawing({ diagram: { panels: [curve] }, graph: {}, state: "done" }), false);
    assert.equal(hasDrawing({ diagram: { panels: [circuit] } }), true);
    assert.equal(hasDrawing({ graph: { nodes: [{ id: "r1" }] } }), true);
    assert.equal(hasDrawing({ graph: {}, state: "waiting-human" }), true);
  });

  it("shows the parts editor only while a circuit waits to be confirmed", () => {
    assert.equal(waitsForYou({ state: "done", graph: { nodes: [{ id: "r1" }] } }), false);
    assert.equal(waitsForYou({ state: "waiting-human" }), true);
  });
});
