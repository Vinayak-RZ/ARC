import { memo } from "react";
import { Handle, Position } from "@xyflow/react";

const PORTS = [
  { pos: Position.Top, id: "t" },
  { pos: Position.Right, id: "r" },
  { pos: Position.Bottom, id: "b" },
  { pos: Position.Left, id: "l" },
];

function StateNodeInner({ data, selected }) {
  const cls = [
    "ds-state-node",
    data.initial ? "is-initial" : "",
    data.active ? "is-active" : "",
    selected ? "is-selected" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cls} title={data.label}>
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
      {data.output != null && data.output !== "" ? <span className="ds-out">z={data.output}</span> : null}
      {PORTS.map(({ pos, id }) => (
        <Handle key={`out-${id}`} type="source" position={pos} id={`${id}-out`} className="ds-handle" />
      ))}
    </div>
  );
}

export const studioNodeTypes = {
  state: memo(StateNodeInner),
};
