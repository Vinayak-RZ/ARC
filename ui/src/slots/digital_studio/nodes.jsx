import { memo } from "react";
import { Handle, Position } from "@xyflow/react";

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
      <Handle type="target" position={Position.Left} id="in" />
      <span>{data.label}</span>
      {data.output != null && data.output !== "" ? <span className="ds-out">z={data.output}</span> : null}
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
}

export const studioNodeTypes = {
  state: memo(StateNodeInner),
};
