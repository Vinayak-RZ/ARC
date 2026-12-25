/** arc.diagram.v1 validation (pure JS). Mirrors visual_kit/diagram_validate.py. */
import { TYPES, pinPosition } from "./geometry/shapes.js";
import { endpoint } from "./geometry/route.js";

export const SCHEMA = "arc.diagram.v1";
export const MAX_POINTS = 4000;

const PANEL_KINDS = new Set(["schematic", "block", "oneline", "waveform"]);
const DRAWN = new Set(["schematic", "block", "oneline"]);
const ROTS = new Set([0, 90, 180, 270]);
const WAVE_STYLES = new Set(["primary", "secondary", "positive", "muted-dashed"]);
const SCALES = new Set(["linear", "log"]);

export function validateDiagram(d) {
  const errors = [];
  if (!d || typeof d !== "object") return ["diagram must be object"];
  if (d.schema !== SCHEMA) errors.push(`schema must be ${SCHEMA}`);
  if (!Array.isArray(d.panels)) {
    errors.push("panels must be array");
    return errors;
  }
  d.panels.forEach((panel, i) => {
    const pfx = `panels[${i}]`;
    if (!PANEL_KINDS.has(panel?.kind)) errors.push(`${pfx}: unknown kind`);
    if (DRAWN.has(panel?.kind)) {
      const byId = Object.fromEntries((panel.components || []).map((c) => [c.id, c]));
      for (const c of panel.components || []) {
        if (!TYPES.includes(c.type)) errors.push(`${pfx}: unknown component ${c.type}`);
        if (c.rot != null && !ROTS.has(c.rot)) errors.push(`${pfx}: bad rot`);
      }
      if (errors.length) return;
      // A wire to a terminal the part does not have used to be drawn to its centre: a wrong circuit.
      for (const ep of (panel.wires || []).flatMap((w) => [w.from, w.to])) {
        const { id, pin } = endpoint(ep);
        if (!byId[id] || !pinPosition(byId[id], pin)) errors.push(`${pfx}: no terminal ${ep}`);
      }
    }
    if (panel.kind === "waveform") {
      for (const s of panel.series || []) {
        if (!WAVE_STYLES.has(s.style || "primary")) errors.push(`${pfx}: bad series style`);
        const n = (s.points || []).length;
        if (n > MAX_POINTS) errors.push(`${pfx}: series ${s.id} exceeds ${MAX_POINTS} points`);
      }
      if (panel.x?.scale && !SCALES.has(panel.x.scale)) errors.push(`${pfx}: bad x scale`);
      if (panel.y?.scale && !SCALES.has(panel.y.scale)) errors.push(`${pfx}: bad y scale`);
    }
  });
  return errors;
}

/** A run's diagram holds drawings (circuit, blocks, one line) and curves. They go under separate tabs. */
export const drawingsOf = (diagram) => (diagram?.panels || []).filter((p) => DRAWN.has(p.kind));
export const figuresOf = (diagram) => (diagram?.panels || []).filter((p) => p.kind === "waveform");
