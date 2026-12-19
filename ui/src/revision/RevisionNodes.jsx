import { memo } from "react";
import { BaseEdge, EdgeLabelRenderer, Handle, Position } from "@xyflow/react";
import { Check } from "lucide-react";

/** One concept card. All state arrives as flags in data so React Flow can memoise it. */
export const ConceptNode = memo(function ConceptNode({ data }) {
  const { concept, state } = data;
  const cls = [
    "rm-map-node",
    `lane-${concept.lane}`,
    state.selected && "is-selected",
    state.dim && "is-dim",
    state.up && "is-up",
    state.down && "is-down",
    state.shaky && "is-shaky",
    state.solid && "is-solid",
    state.ready && "is-ready",
    state.fog && "is-fog",
    state.step && "is-step",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cls} data-concept={concept.id} title={concept.title}>
      <Handle type="target" position={Position.Left} className="rm-handle" isConnectable={false} />
      <span className="rm-map-dot" aria-hidden="true" />
      <span className="rm-map-title">{concept.title}</span>
      {state.step ? (
        <span className="rm-map-step" aria-label={`Step ${state.step}`}>
          {state.step}
        </span>
      ) : null}
      {state.solid ? (
        <span className="rm-map-mark is-solid" aria-label="Solid">
          <Check size={11} strokeWidth={3} aria-hidden />
        </span>
      ) : state.shaky ? (
        <span className="rm-map-mark is-shaky" aria-label="Shaky" />
      ) : state.ready ? (
        <span className="rm-map-mark is-ready" aria-label="Ready to learn" />
      ) : null}
      <Handle type="source" position={Position.Right} className="rm-handle" isConnectable={false} />
    </div>
  );
});

/** The framed card behind a subject's concepts (concept level). */
export const FrameNode = memo(function FrameNode({ data }) {
  const { frame, dim, fog, onZoomTo } = data;
  return (
    <div
      className={`rm-frame lane-${frame.laneId}${dim ? " is-dim" : ""}${fog ? " is-fog" : ""}`}
      style={{ width: frame.w, height: frame.h }}
    >
      <button type="button" className="rm-frame-head nodrag" onClick={() => onZoomTo(frame.id)}>
        <span className="rm-frame-code">{frame.code}</span>
        <span className="rm-frame-title">{frame.title}</span>
      </button>
    </div>
  );
});

/** A whole subject as one card (subject level, zoomed out). */
export const SubjectNode = memo(function SubjectNode({ data }) {
  const { frame, state, solidCount } = data;
  const cls = [
    "rm-subject",
    `lane-${frame.laneId}`,
    state.dim && "is-dim",
    state.fog && "is-fog",
    state.selected && "is-selected",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cls} style={{ width: frame.w, height: 92 }}>
      <Handle type="target" position={Position.Left} className="rm-handle" isConnectable={false} />
      <span className="rm-frame-code">{frame.code}</span>
      <strong className="rm-subject-title">{frame.title}</strong>
      <span className="rm-subject-meta">
        {frame.count} {frame.count === 1 ? "concept" : "concepts"}
        {solidCount ? ` · ${solidCount} solid` : ""}
      </span>
      <Handle type="source" position={Position.Right} className="rm-handle" isConnectable={false} />
    </div>
  );
});

function hashOf(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

/** Polyline through points with rounded corners. */
function rounded(points, radius) {
  const pts = points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const l1 = Math.hypot(x1 - x0, y1 - y0);
    const l2 = Math.hypot(x2 - x1, y2 - y1);
    const rr = Math.min(radius, l1 / 2, l2 / 2);
    d += ` L ${x1 + ((x0 - x1) / l1) * rr} ${y1 + ((y0 - y1) / l1) * rr}`;
    d += ` Q ${x1} ${y1} ${x1 + ((x2 - x1) / l2) * rr} ${y1 + ((y2 - y1) / l2) * rr}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L ${last[0]} ${last[1]}`;
}

/**
 * Metro routing: leave the source, run along, turn in the gap before the target column
 * (staggered so parallel edges do not stack), then enter. Same-column links bulge into the gap on the right.
 */
function routeEdge(id, sx, sy, tx, ty) {
  const j = hashOf(id) % 6;
  let pts;
  let labelX;
  if (tx < sx) {
    const cx = sx + 16 + j * 5;
    pts = [[sx, sy], [cx, sy], [cx, ty], [sx, ty]];
    labelX = cx;
  } else {
    const cx = tx - 22 - j * 6;
    pts = [[sx, sy], [cx, sy], [cx, ty], [tx, ty]];
    labelX = cx;
  }
  return [rounded(pts, 12), labelX, (sy + ty) / 2];
}

/**
 * Metro-style edge: orthogonal with rounded corners, coloured by the lane it leaves.
 * When traced, a dash flows along it in the direction of the dependency.
 */
export const FlowEdge = memo(function FlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}) {
  const [path, labelX, labelY] = routeEdge(id, sourceX, sourceY, targetX, targetY);
  const cls = [
    "rm-edge",
    `lane-${data.lane}`,
    data.kind === "helps" && "is-helps",
    data.traced && "is-traced",
    data.dim && "is-dim",
    data.selected && "is-selected",
    data.fog && "is-fog",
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

export const ColHead = memo(function ColHead({ data }) {
  return (
    <div className={`rm-colhead${data.current ? " is-current" : ""}`} style={{ width: data.w }}>
      {data.label}
      {data.current ? <span className="rm-now">You are here</span> : null}
    </div>
  );
});

export const nodeTypes = { concept: ConceptNode, frame: FrameNode, subject: SubjectNode, colhead: ColHead };
export const edgeTypes = { flow: FlowEdge };
