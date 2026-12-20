import { memo } from "react";
import { Handle, Position } from "@xyflow/react";

const PORTS = [
  { pos: Position.Top, id: "t" },
  { pos: Position.Right, id: "r" },
  { pos: Position.Bottom, id: "b" },
  { pos: Position.Left, id: "l" },
];

const R = 42;

/** Entry arrow into the initial state, drawn from the side with the most free room. */
function EntryArrow({ angle }) {
  const rad = (angle * Math.PI) / 180;
  const c = 42;
  const x1 = c + Math.cos(rad) * (R + 30);
  const y1 = c + Math.sin(rad) * (R + 30);
  const x2 = c + Math.cos(rad) * (R + 3);
  const y2 = c + Math.sin(rad) * (R + 3);
  const hx = Math.cos(rad);
  const hy = Math.sin(rad);
  const p1 = `${x2 - hx * 8 - hy * 4.5},${y2 - hy * 8 + hx * 4.5}`;
  const p2 = `${x2 - hx * 8 + hy * 4.5},${y2 - hy * 8 - hx * 4.5}`;
  return (
    <svg className="ds-entry" width="84" height="84" viewBox="0 0 84 84" aria-hidden="true" data-testid="entry-arrow">
      <line x1={x1} y1={y1} x2={x2 - hx * 6} y2={y2 - hy * 6} />
      <polygon points={`${x2},${y2} ${p1} ${p2}`} />
    </svg>
  );
}

function StateNodeInner({ data, selected }) {
  const showOut = data.moore && data.output != null && data.output !== "";
  const cls = [
    "ds-state-node",
    data.initial ? "is-initial" : "",
    data.accepting ? "is-accept" : "",
    data.active ? "is-active" : "",
    selected ? "is-selected" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cls} title={data.label}>
      {data.initial ? <EntryArrow angle={data.entryAngle ?? 180} /> : null}
      {PORTS.map(({ pos, id }) => (
        <Handle
          key={`in-${id}`}
          type="target"
          position={pos}
          id={`${id}-in`}
          className="ds-handle"
          isConnectableStart={false}
        />
      ))}
      <span className="ds-state-label">{data.label}</span>
      {showOut ? <span className="ds-out">z={data.output}</span> : null}
      {PORTS.map(({ pos, id }) => (
        <Handle key={`out-${id}`} type="source" position={pos} id={`${id}-out`} className="ds-handle" />
      ))}
    </div>
  );
}

export const studioNodeTypes = {
  state: memo(StateNodeInner),
};
