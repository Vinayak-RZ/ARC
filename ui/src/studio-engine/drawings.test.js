/**
 * Every drawing Arc can make, checked on the picture itself: the SVG is rendered, its lines are
 * read back, and they must join exactly the terminals the circuit names.
 *
 * drawings.json comes from the drawing code: python tests/unit/test_drawings.py
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { SPARE, TYPES, pinPosition, shapeOf } from "./geometry/shapes.js";
import { bodyRect } from "./geometry/route.js";
import { layoutDrawing } from "./geometry/layout.js";
import { validateDiagram } from "./spec.js";
import { pictureFaults } from "./drawingFaults.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const { terminals, drawings } = JSON.parse(fs.readFileSync(path.join(here, "drawings.json"), "utf8"));

async function renderer() {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "arc-drawings-")), "page.cjs");
  await build({
    stdin: {
      contents: `import { renderToStaticMarkup } from "react-dom/server"; import { Schematic } from "./renderers/Schematic.jsx";
        export const render = (panel) => renderToStaticMarkup(<Schematic panel={panel} />);`,
      resolveDir: here,
      loader: "jsx",
    },
    bundle: true, platform: "node", format: "cjs", jsx: "automatic", outfile: out, logLevel: "error",
  });
  return createRequire(import.meta.url)(out).render;
}
const render = await renderer();
const hits = ([a0, b0, a1, b1], [c0, d0, c1, d1]) => a0 < c1 - 0.01 && c0 < a1 - 0.01 && b0 < d1 - 0.01 && d0 < b1 - 0.01;

describe("drawings", () => {
  it("has the same terminals as the server", () => {
    const mine = Object.fromEntries(TYPES.map((type) => [type, Object.keys(shapeOf({ type }).pins).sort()]));
    assert.deepEqual(mine, Object.fromEntries(Object.entries(terminals).map(([type, pins]) => [type, [...pins].sort()])));
  });

  for (const [name, panel] of Object.entries(drawings)) {
    it(`${name}: joined as named, nothing loose, nothing shorted`, () => {
      assert.deepEqual(validateDiagram({ schema: "arc.diagram.v1", panels: [panel] }), []);
      assert.deepEqual(pictureFaults(panel, render(panel), { pinPosition, terminals, spare: SPARE }), []);
    });

    it(`${name}: no symbol or word covers another`, () => {
      const { labels } = layoutDrawing(panel);
      const bodies = panel.components.map((c) => ({ id: c.id, rect: bodyRect(c).map((v) => v * 40) }));
      const words = [...new Map(labels.map((l) => [l.id, l])).values()];
      const pairs = [...bodies, ...words].flatMap((a, i, all) => all.slice(i + 1).filter((b) => hits(a.rect, b.rect)).map((b) => `${a.id} covers ${b.id}`));
      assert.deepEqual(pairs, []);
    });
  }

  it("reports a wire to a terminal the part does not have", () => {
    const panel = { kind: "schematic", components: [{ id: "d", type: "diode", at: [0, 0] }, { id: "r", type: "resistor", at: [4, 0] }], wires: [{ from: "d.b", to: "r.a" }] };
    assert.deepEqual(validateDiagram({ schema: "arc.diagram.v1", panels: [panel] }), ["panels[0]: no terminal d.b"]);
  });
});
