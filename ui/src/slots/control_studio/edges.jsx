import { BaseEdge, EdgeLabelRenderer } from "@xyflow/react";
import { Tex } from "./Tex.jsx";

// Orthogonal polyline with small rounded corners.
function roundedPath(points, r = 8) {
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [px, py] = points[i - 1];
    const [cx, cy] = points[i];
    const [nx, ny] = points[i + 1];
    const inLen = Math.hypot(cx - px, cy - py);
    const outLen = Math.hypot(nx - cx, ny - cy);
    const rr = Math.min(r, inLen / 2, outLen / 2);
    const ax = cx - ((cx - px) / (inLen || 1)) * rr;
    const ay = cy - ((cy - py) / (inLen || 1)) * rr;
    const bx = cx + ((nx - cx) / (outLen || 1)) * rr;
    const by = cy + ((ny - cy) / (outLen || 1)) * rr;
    d += ` L ${ax} ${ay} Q ${cx} ${cy} ${bx} ${by}`;
  }
  const last = points[points.length - 1];
  return `${d} L ${last[0]} ${last[1]}`;
}

function feedbackPath(sourceX, sourceY, targetX, targetY) {
  const drop = 40;
  const midY = Math.max(sourceY, targetY) + drop;
  return roundedPath([
    [sourceX, sourceY],
    [sourceX, midY],
    [targetX, midY],
    [targetX, targetY],
  ]);
}

const WIRE = { stroke: "var(--cs-wire)", strokeWidth: 1.5, zIndex: 0 };

export function SignalEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  targetHandleId,
  data,
  markerEnd,
}) {
  const below = data?.route === "below" || targetHandleId === "feedback";
  const label = data?.label || "";
  if (below) {
    const path = feedbackPath(sourceX, sourceY, targetX, targetY);
    return (
      <>
        <BaseEdge id={id} path={path} markerEnd={markerEnd} interactionWidth={22} style={WIRE} />
        <circle cx={sourceX} cy={sourceY} r={3.5} className="studio-branch-dot" />
      </>
    );
  }
  const railY = sourceY;
  const path = `M ${sourceX} ${railY} L ${targetX} ${railY}`;
  const labelX = (sourceX + targetX) / 2;
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} interactionWidth={22} style={WIRE} />
      {label ? (
        <EdgeLabelRenderer>
          <span
            className="studio-edge-signal"
            style={{
              transform: `translate(-50%, calc(-100% - 7px)) translate(${labelX}px,${railY}px)`,
            }}
          >
            <Tex tex={label} plain={label} />
          </span>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

export const studioEdgeTypes = { signal: SignalEdge };

// Textbook signal names: r reference, e error, u control effort, y output.
export function wireLabel(from, to, blocksById) {
  const [tb, tp] = to.split(":");
  if (tp === "feedback") return "";
  const [fb] = from.split(":");
  const src = blocksById[fb];
  const tgt = blocksById[tb];
  const st = src?.type || "";
  const tt = tgt?.type || "";
  if (st === "step" || st === "ramp" || st === "sine") return "r";
  if (st === "sum") return "e";
  if (tt === "scope") return "y";
  if (st.startsWith("plant_")) return "y";
  if (tt.startsWith("plant_")) return "u";
  if (st === "pid") return "u";
  return "";
}
