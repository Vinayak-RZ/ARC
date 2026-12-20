import { memo } from "react";
import { BaseEdge, EdgeLabelRenderer, useInternalNode } from "@xyflow/react";

function centerOf(node) {
  const w = node.measured?.width ?? 76;
  const h = node.measured?.height ?? 76;
  const p = node.internals.positionAbsolute;
  return { x: p.x + w / 2, y: p.y + h / 2, r: Math.min(w, h) / 2 };
}

/**
 * Transition edge drawn centre to centre, independent of which port was used:
 *  - one edge between two states is a straight arrow,
 *  - A->B and B->A (or repeated pairs) bow to opposite sides so they never overlap,
 *  - a self-loop rises above the state with its label at the apex.
 * The label is a pill on the canvas colour so it never collides with the stroke or arrowhead.
 */
function FsmEdgeInner({ id, source, target, markerEnd, selected, data, interactionWidth }) {
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  if (!s || !t) return null;
  const a = centerOf(s);
  const label = data?.label ?? "";
  let path;
  let lx;
  let ly;
  if (source === target) {
    const idx = data?.loopIdx ?? 0;
    const ang = (38 * Math.PI) / 180;
    const sx = a.x - Math.sin(ang) * a.r;
    const ex = a.x + Math.sin(ang) * (a.r + 3);
    const sy = a.y - Math.cos(ang) * a.r;
    const ey = a.y - Math.cos(ang) * (a.r + 3);
    const top = a.y - a.r - 44 - idx * 28;
    const flare = 14 + idx * 8;
    path = `M${sx},${sy} C${sx - flare},${top} ${ex + flare},${top} ${ex},${ey}`;
    lx = a.x;
    ly = 0.25 * sy + 0.75 * top;
  } else {
    const b = centerOf(t);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const bend = data?.bend ?? 0;
    const cx = (a.x + b.x) / 2 + nx * bend * 2;
    const cy = (a.y + b.y) / 2 + ny * bend * 2;
    const unit = (px, py, qx, qy) => {
      const l = Math.hypot(qx - px, qy - py) || 1;
      return [(qx - px) / l, (qy - py) / l];
    };
    const [ux, uy] = unit(a.x, a.y, cx, cy);
    const [vx, vy] = unit(b.x, b.y, cx, cy);
    const sx = a.x + ux * a.r;
    const sy = a.y + uy * a.r;
    const ex = b.x + vx * (b.r + 3);
    const ey = b.y + vy * (b.r + 3);
    path = `M${sx},${sy} Q${cx},${cy} ${ex},${ey}`;
    lx = 0.25 * sx + 0.5 * cx + 0.25 * ex;
    ly = 0.25 * sy + 0.5 * cy + 0.25 * ey;
  }
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} interactionWidth={interactionWidth ?? 24} />
      <EdgeLabelRenderer>
        <span
          className={`ds-edge-label nodrag nopan${selected ? " is-selected" : ""}`}
          style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)` }}
          data-testid={`edge-label-${id}`}
        >
          {label}
        </span>
      </EdgeLabelRenderer>
    </>
  );
}

export const studioEdgeTypes = { fsm: memo(FsmEdgeInner) };
