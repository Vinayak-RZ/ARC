import { memo, useEffect, useRef, useState } from "react";
import { BaseEdge, EdgeLabelRenderer, Handle, Position } from "@xyflow/react";
import { Activity, AudioWaveform, Check, Cog, Cpu, Gauge, Network, Power, Sigma, SlidersHorizontal, Zap } from "lucide-react";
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
  const was = useRef(state.solid);
  const [just, setJust] = useState(false);
  useEffect(() => {
    if (state.solid && !was.current) {
      setJust(true);
      const t = setTimeout(() => setJust(false), 900);
      was.current = true;
      return () => clearTimeout(t);
    }
    was.current = state.solid;
    return undefined;
  }, [state.solid]);
  const cls = [
    "rm-orb-node",
    `lane-${concept.lane}`,
    state.selected && "is-selected",
    state.dim && "is-dim",
    state.up && "is-up",
    state.down && "is-down",
    state.shaky && "is-shaky",
    state.solid && "is-solid",
    state.open && !state.solid && !state.shaky && "is-open",
    state.step && "is-step",
    just && "is-just",
  ]
    .filter(Boolean)
    .join(" ");
  const half = (LAYOUT.nodeW - LAYOUT.orb) / 2;
  return (
    <div className={cls} data-concept={concept.id} title={concept.title} style={{ width: LAYOUT.nodeW, height: LAYOUT.nodeH }}>
      <Handle
        type="target"
        position={Position.Left}
        className="rm-handle"
        isConnectable={false}
        style={{ left: half, top: LAYOUT.orb / 2 }}
      />
      <span className="rm-orb" style={{ width: LAYOUT.orb, height: LAYOUT.orb }}>
        <Icon size={20} strokeWidth={2} aria-hidden="true" />
        {state.solid ? (
          <span className="rm-orb-badge is-solid" aria-label="Mastered">
            <Check size={11} strokeWidth={3.5} aria-hidden />
          </span>
        ) : state.shaky ? (
          <span className="rm-orb-badge is-shaky" aria-label="Shaky">!</span>
        ) : null}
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
        style={{ left: half + LAYOUT.orb, right: "auto", top: LAYOUT.orb / 2 }}
      />
    </div>
  );
});

/** A tinted strip behind one area of the board. */
export const BandNode = memo(function BandNode({ data }) {
  return (
    <div className={`rm-band lane-${data.lane}${data.dim ? " is-dim" : ""}`} style={{ width: data.w, height: data.h }}>
      <span className="rm-band-label">{data.label}</span>
    </div>
  );
});

/**
 * Smooth link from one orb to the next. Calm at rest, coloured by lane when traced
 * or when both ends are mastered, with a dash that runs in the direction of the dependency.
 */
export const FlowEdge = memo(function FlowEdge({ id, sourceX, sourceY, targetX, targetY, data }) {
  const dx = Math.max(36, (targetX - sourceX) * 0.5);
  const path = `M ${sourceX} ${sourceY} C ${sourceX + dx} ${sourceY}, ${targetX - dx} ${targetY}, ${targetX} ${targetY}`;
  const labelX = (sourceX + targetX) / 2;
  const labelY = (sourceY + targetY) / 2;
  const cls = [
    "rm-edge",
    `lane-${data.lane}`,
    data.kind === "helps" && "is-helps",
    data.traced && "is-traced",
    data.learned && "is-learned",
    data.dim && "is-dim",
    data.selected && "is-selected",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <>
      <BaseEdge id={id} path={path} className={cls} interactionWidth={16} />
      {data.traced && data.flow ? <path d={path} className={`rm-edge-flow lane-${data.lane}`} /> : null}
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

export const nodeTypes = { concept: ConceptNode, band: BandNode };
export const edgeTypes = { flow: FlowEdge };
