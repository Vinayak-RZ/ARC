import { memo } from "react";
import { BaseEdge, EdgeLabelRenderer, Handle, Position } from "@xyflow/react";
import { Activity, AudioWaveform, Cog, Cpu, Gauge, Network, Power, Sigma, SlidersHorizontal, Zap } from "lucide-react";
import { LAYOUT } from "./graph.js";

const LANE_ICON = {
  maths: Sigma,
  electronics: Cpu,
  signals: AudioWaveform,
  circuits: Zap,
  control: SlidersHorizontal,
  machines: Cog,
  power: Network,
  measure: Gauge,
  pe: Power,
};

/** One concept as a round skill node. All state arrives as flags in data so React Flow can memoise it. */
export const ConceptNode = memo(function ConceptNode({ data }) {
  const { concept, state } = data;
  const Icon = LANE_ICON[concept.lane] || Activity;
  const cls = [
    "rm-orb-node",
    `lane-${concept.lane}`,
    state.selected && "is-selected",
    state.dim && "is-dim",
    state.up && "is-up",
    state.down && "is-down",
    state.step && "is-step",
    state.hub && "is-hub",
  ]
    .filter(Boolean)
    .join(" ");
  const R = data.r;
  const size = Math.round(R * 2);
  return (
    <div
      className={cls}
      data-concept={concept.id}
      title={concept.title}
      style={{ width: LAYOUT.nodeW, height: size + LAYOUT.label }}
    >
      <Handle type="target" position={Position.Left} className="rm-handle" isConnectable={false} style={{ left: LAYOUT.nodeW / 2, top: R }} />
      <span className="rm-orb" style={{ width: size, height: size }}>
        <Icon size={Math.round(R * 0.8)} strokeWidth={2} aria-hidden="true" />
        {state.step ? (
          <span className="rm-orb-step" aria-label={`Step ${state.step}`}>
            {state.step}
          </span>
        ) : null}
      </span>
      <span className="rm-orb-title">{concept.title}</span>
      <Handle type="source" position={Position.Right} className="rm-handle" isConnectable={false} style={{ left: LAYOUT.nodeW / 2, right: "auto", top: R }} />
    </div>
  );
});

/**
 * Straight link from one orb to the next. Faint at rest, bright when traced, with a dash
 * that runs in the direction of the dependency.
 */
export const FlowEdge = memo(function FlowEdge({ id, sourceX, sourceY, targetX, targetY, markerEnd, data }) {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const len = Math.max(Math.hypot(dx, dy), 1);
  const ux = dx / len;
  const uy = dy / len;
  // Start and stop at the rim of each orb, so the arrow lands on the edge of the node it points at.
  const x1 = sourceX + ux * (data.rs + 2);
  const y1 = sourceY + uy * (data.rs + 2);
  const x2 = targetX - ux * (data.rt + 3);
  const y2 = targetY - uy * (data.rt + 3);
  const path = `M ${x1} ${y1} L ${x2} ${y2}`;
  const labelX = (x1 + x2) / 2;
  const labelY = (y1 + y2) / 2;
  const cls = [
    "rm-edge",
    data.kind === "helps" && "is-helps",
    data.traced && "is-traced",
    data.dim && "is-dim",
    data.selected && "is-selected",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <>
      <BaseEdge id={id} path={path} className={cls} markerEnd={markerEnd} interactionWidth={14} />
      {data.traced && data.flow ? <path d={path} className="rm-edge-flow" /> : null}
      {data.showReason ? (
        <EdgeLabelRenderer>
          <div
            className="rm-edge-reason nodrag nopan"
            style={{ transform: `translate(-50%, -100%) translate(${labelX}px, ${labelY - 8}px)` }}
          >
            <span className="rm-edge-kind">{data.kind === "needs" ? "Needs" : "Helps"}</span> {data.why}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
});

/** A horizontal stripe of the board: one level of the prerequisite chain, named at the left edge. */
export const TierNode = memo(function TierNode({ data }) {
  return (
    <div className={`rm-tier${data.odd ? " is-odd" : ""}`} style={{ width: data.w, height: data.h }}>
      <span className="rm-tier-label">
        <b>{data.index + 1}</b> {data.label}
      </span>
    </div>
  );
});

/** One area's own territory in the lower half of the board. */
export const AreaNode = memo(function AreaNode({ data }) {
  return (
    <div className={`rm-area lane-${data.lane}${data.plain ? " is-plain" : ""}${data.dim ? " is-dim" : ""}`} style={{ width: data.w, height: data.h }}>
      <span className="rm-area-label">
        <i aria-hidden="true" />
        {data.label}
        <em>{data.count}</em>
      </span>
    </div>
  );
});

export const nodeTypes = { concept: ConceptNode, tier: TierNode, area: AreaNode };
export const edgeTypes = { flow: FlowEdge };
