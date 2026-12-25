import { memo } from "react";
import { BaseEdge, Handle, Position } from "@xyflow/react";
import { LAYOUT } from "./graph.js";
import { topicPaths } from "./topicArt.js";

/** One concept as a bold Big colour schematic node with its real SVG artwork. */
export const ConceptNode = memo(function ConceptNode({ data }) {
  const { concept, state } = data;
  const paths = topicPaths(concept.id);
  const cls = [
    "rm-orb-node",
    `lane-${concept.lane}`,
    state.selected && "is-selected",
    state.dim && "is-dim",
    state.up && "is-up",
    state.down && "is-down",
    state.step && "is-step",
    state.hub && "is-hub",
    state.inArea && "is-in-area",
  ]
    .filter(Boolean)
    .join(" ");
  const R = data.r;
  const size = Math.round(R * 2 + 10);
  const svgW = Math.round(size * 0.68);
  const svgH = Math.round(svgW * 0.6875);
  return (
    <div
      className={cls}
      data-subject={concept.lane}
      data-concept={concept.id}
      title={concept.title}
      style={{ width: LAYOUT.nodeW, height: size + LAYOUT.label }}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="rm-handle"
        isConnectable={false}
        style={{ left: LAYOUT.nodeW / 2, top: size / 2 }}
      />
      <span className="rm-orb" style={{ width: size, height: size }}>
        {paths.length ? (
          <svg
            viewBox="0 0 64 44"
            width={svgW}
            height={svgH}
            className="rm-orb-art"
            aria-hidden="true"
          >
            {paths.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </svg>
        ) : (
          <span className="rm-orb-glyph" aria-hidden="true">
            {concept.title.slice(0, 2)}
          </span>
        )}
        {state.step ? (
          <span className="rm-orb-step" aria-label={`Step ${state.step}`}>
            {state.step}
          </span>
        ) : null}
      </span>
      <span className="rm-orb-title">{concept.title}</span>
      <Handle
        type="source"
        position={Position.Right}
        className="rm-handle"
        isConnectable={false}
        style={{ left: LAYOUT.nodeW / 2, right: "auto", top: size / 2 }}
      />
    </div>
  );
});

/**
 * Live-wire schematic link: solid for "is needed for", dashed for "also helps".
 * Traced/selected routes thicken and carry animated flowing beads toward the target.
 */
export const FlowEdge = memo(function FlowEdge({ id, sourceX, sourceY, targetX, targetY, markerEnd, data }) {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const len = Math.max(Math.hypot(dx, dy), 1);
  const ux = dx / len;
  const uy = dy / len;
  // Trim cleanly to the rim of each circular schematic node.
  const x1 = sourceX + ux * (data.rs + 6);
  const y1 = sourceY + uy * (data.rs + 6);
  const x2 = targetX - ux * (data.rt + 8);
  const y2 = targetY - uy * (data.rt + 8);
  const path = `M ${x1} ${y1} L ${x2} ${y2}`;
  const cls = [
    "rm-edge",
    data.kind === "helps" && "is-helps",
    data.traced && "is-traced",
    data.dim && "is-dim",
    data.selected && "is-selected",
    data.local && "is-local",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <>
      <BaseEdge id={id} path={path} className={cls} markerEnd={markerEnd} interactionWidth={18} />
      {data.traced && data.flow ? <path d={path} className="rm-edge-flow" /> : null}
    </>
  );
});

/** Upper drafting band: Foundations / Core ideas with bold square-cornered Big colour label. */
export const TierNode = memo(function TierNode({ data }) {
  return (
    <div
      className={`rm-tier${data.odd ? " is-odd" : ""}`}
      style={{ width: data.w, height: data.h }}
    >
      <span className="rm-tier-label">
        <b>{String(data.index + 1).padStart(2, "0")}</b>
        <span>{data.label}</span>
      </span>
    </div>
  );
});

/** Flat edge-to-edge Big colour subject territory block on the 2D schematic canvas. */
export const AreaNode = memo(function AreaNode({ data }) {
  return (
    <div
      className={`rm-area lane-${data.lane}${data.plain ? " is-plain" : ""}${data.dim ? " is-dim" : ""}`}
      data-subject={data.lane}
      style={{ width: data.w, height: data.h }}
    >
      <span className="rm-area-label">
        <span className="rm-area-name">{data.label}</span>
        <em>{data.count}</em>
      </span>
    </div>
  );
});

export const nodeTypes = { concept: ConceptNode, tier: TierNode, area: AreaNode };
export const edgeTypes = { flow: FlowEdge };
