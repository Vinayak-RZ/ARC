import { memo } from "react";
import { Handle, Position } from "@xyflow/react";
import { fmtNs } from "./logicModel.js";

// IEEE distinctive-shape gate symbols on a 64 x 44 canvas. The right edge (x = 64) is the output pin.
const W = 64;
const H = 44;
const BUBBLE = new Set(["NAND", "NOR", "XNOR", "NOT"]);

const AND_BODY = "M6 4 H34 A18 18 0 0 1 34 40 H6 Z";
const OR_BODY = "M6 4 C26 4 44 10 52 22 C44 34 26 40 6 40 C13 30 13 14 6 4 Z";
const TRI_BODY = "M8 5 L50 22 L8 39 Z";
const XOR_EXTRA = "M1 4 C8 14 8 30 1 40";

/** Input lead height: spread over the gate body (y 4..40) so wires arrive horizontally. */
export function pinY(k, n) {
  return n === 1 ? H / 2 : 4 + (36 * (k + 1)) / (n + 1);
}

function bodyFor(type) {
  switch (type) {
    case "AND":
    case "NAND":
      return { d: AND_BODY, tip: 52, stub: 6 };
    case "OR":
    case "NOR":
      return { d: OR_BODY, tip: 52, stub: 10 };
    case "XOR":
    case "XNOR":
      return { d: OR_BODY, tip: 52, stub: 10, shift: true };
    default:
      return { d: TRI_BODY, tip: 50, stub: 8 };
  }
}

export function GateSymbol({ type, fanin = 2 }) {
  const b = bodyFor(type);
  const bubble = BUBBLE.has(type);
  const tip = b.tip;
  const pinFrom = bubble ? tip + 8 : tip;
  const stubs = [];
  for (let k = 0; k < fanin; k += 1) {
    const y = pinY(k, fanin);
    stubs.push(<line key={k} x1="0" y1={y} x2={b.shift ? b.stub + 3 : b.stub} y2={y} />);
  }
  return (
    <svg className="ds-gate-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <g className="ds-gate-ink">
        {stubs}
        {b.shift ? (
          <g transform="translate(5 0)">
            <path d={b.d} className="ds-gate-body" />
          </g>
        ) : (
          <path d={b.d} className="ds-gate-body" />
        )}
        {b.shift ? <path d={XOR_EXTRA} fill="none" transform="translate(1 0)" /> : null}
        {bubble ? <circle cx={tip + 4 + (b.shift ? 5 : 0)} cy="22" r="4" className="ds-gate-body" /> : null}
        <line x1={pinFrom + (b.shift ? 5 : 0)} y1="22" x2={W} y2="22" />
      </g>
    </svg>
  );
}

function ArrivalTag({ value }) {
  if (value == null) return null;
  return <span className="ds-arrival tabular-nums">t={fmtNs(value)} ns</span>;
}

function GateNodeInner({ data, selected }) {
  const cls = ["ds-gate-node", selected ? "is-selected" : "", data.critical ? "is-critical" : ""]
    .filter(Boolean)
    .join(" ");
  const n = data.fanin;
  return (
    <div className={cls} data-testid={`gate-${data.id}`} title={`${data.id}: ${data.gtype}`}>
      <ArrivalTag value={data.arrival} />
      {Array.from({ length: n }, (_, k) => (
        <Handle
          key={k}
          id={`in-${k}`}
          type="target"
          position={Position.Left}
          className="ds-pin"
          style={{ top: pinY(k, n) }}
          isConnectableStart={false}
        />
      ))}
      <GateSymbol type={data.gtype} fanin={n} />
      <Handle id="out" type="source" position={Position.Right} className="ds-pin" style={{ top: H / 2 }} />
      <span className="ds-gate-id">
        {data.id} <span className="ds-gate-type">{data.gtype}</span>
      </span>
    </div>
  );
}

function InputNodeInner({ data, selected }) {
  const cls = ["ds-port-node", "is-input", selected ? "is-selected" : "", data.critical ? "is-critical" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cls} data-testid={`input-${data.id}`}>
      <span>{data.id}</span>
      <Handle id="out" type="source" position={Position.Right} className="ds-pin" />
    </div>
  );
}

function OutputNodeInner({ data, selected }) {
  const cls = ["ds-port-node", "is-output", selected ? "is-selected" : "", data.critical ? "is-critical" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cls} data-testid={`output-${data.id}`}>
      <ArrivalTag value={data.arrival} />
      <Handle id="in" type="target" position={Position.Left} className="ds-pin" isConnectableStart={false} />
      <span>{data.id}</span>
    </div>
  );
}

export const logicNodeTypes = {
  gate: memo(GateNodeInner),
  portIn: memo(InputNodeInner),
  portOut: memo(OutputNodeInner),
};
