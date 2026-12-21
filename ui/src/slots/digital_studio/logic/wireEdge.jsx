import { memo } from "react";
import { BaseEdge } from "@xyflow/react";

const R = 5;

/** Orthogonal path with small rounded corners: out of the source, down its own channel, into the pin. */
export function wirePath(sx, sy, tx, ty, bendX) {
  const bx = Math.max(sx + 2 * R, Math.min(bendX, tx - 2 * R));
  if (Math.abs(ty - sy) < 1) return `M${sx},${sy} H${tx}`;
  const dir = ty > sy ? 1 : -1;
  const r = Math.min(R, Math.abs(ty - sy) / 2);
  return [
    `M${sx},${sy}`,
    `H${bx - r}`,
    `Q${bx},${sy} ${bx},${sy + dir * r}`,
    `V${ty - dir * r}`,
    `Q${bx},${ty} ${bx + r},${ty}`,
    `H${tx}`,
  ].join(" ");
}

/**
 * A wire with its own vertical channel (data.bendX is chosen per source so wires into the same column
 * never share a vertical run) and a junction dot where one source fans out.
 */
function WireInner({ id, sourceX, sourceY, targetX, targetY, data, style, markerEnd, interactionWidth }) {
  const path = wirePath(sourceX, sourceY, targetX, targetY, data?.bendX ?? (sourceX + targetX) / 2);
  const dotX = data?.dotX;
  return (
    <>
      <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} interactionWidth={interactionWidth ?? 20} />
      {data?.dot && dotX != null ? <circle cx={Math.max(sourceX + 2 * R, Math.min(dotX, targetX - 2 * R))} cy={sourceY} r={3} className="ds-junction" /> : null}
    </>
  );
}

export const logicEdgeTypes = { wire: memo(WireInner) };
