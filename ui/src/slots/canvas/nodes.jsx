import { Handle, Position } from "@xyflow/react";
import { normRot } from "./graph.js";

function Glyph({ kind }) {
  if (kind === "capacitor") {
    return (
      <svg width="26" height="14" aria-hidden="true">
        <path d="M1 7 H10 M16 7 H25 M10 1 V13 M16 1 V13" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  if (kind === "inductor") {
    return (
      <svg width="26" height="14" aria-hidden="true">
        <path d="M1 7 H5 a3.5 3.5 0 0 1 7 0 a3.5 3.5 0 0 1 7 0 H25" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  if (kind === "source_v") {
    return (
      <svg width="24" height="20" aria-hidden="true">
        <circle cx="12" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <text x="7.5" y="11" textAnchor="middle" fontSize="10" fontWeight="600" fill="currentColor">
          +
        </text>
        <text x="16.5" y="11" textAnchor="middle" fontSize="10" fontWeight="600" fill="currentColor">
          −
        </text>
      </svg>
    );
  }
  if (kind === "source_i") {
    return (
      <svg width="20" height="20" aria-hidden="true">
        <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M10 4 V15 M7 12 L10 15 L13 12" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  if (kind === "diode") {
    return (
      <svg width="22" height="16" aria-hidden="true">
        <path d="M2 8 H7 L15 2 V14 L7 8 H2 M15 8 H20 M15 2 V14" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  if (kind === "switch") {
    return (
      <svg width="26" height="16" aria-hidden="true">
        <path d="M2 12 H8 L20 4 M20 4 H24 M2 12 H2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="8" cy="12" r="1.6" fill="currentColor" />
        <circle cx="20" cy="12" r="1.6" fill="currentColor" />
      </svg>
    );
  }
  if (kind === "ground") {
    return (
      <svg width="20" height="14" aria-hidden="true">
        <path d="M10 1 V6 M3 6 H17 M5 9 H15 M7 12 H13" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  return (
    <svg width="28" height="12" aria-hidden="true">
      <path d="M1 6 H5 L8 1 L14 11 L17 1 L20 11 L23 6 H27" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function formatPartValue(kind, value, unit) {
  if (value == null || kind === "ground") return "";
  const v = Number(value);
  if (Number.isNaN(v)) return "";
  if (kind === "resistor") {
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)} MΩ`;
    if (v >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)} kΩ`;
    return `${v} Ω`;
  }
  if (kind === "capacitor") {
    if (v < 1e-6) return `${(v * 1e9).toFixed(0)} nF`;
    if (v < 1e-3) return `${(v * 1e6).toFixed(v * 1e6 >= 10 ? 0 : 1)} µF`;
    if (v < 1) return `${(v * 1e3).toFixed(1)} mF`;
    return `${v} F`;
  }
  if (kind === "inductor") {
    if (v <= 1e-3) return `${(v * 1e3).toFixed(1)} mH`;
    return `${v} H`;
  }
  if (kind === "source_v") return `${v} V`;
  if (kind === "source_i") return `${v} A`;
  if (kind === "switch") return v >= 0.5 ? "closed" : "open";
  if (kind === "diode") return "diode";
  return unit ? `${v} ${unit}` : String(v);
}

export function JunctionNode({ selected }) {
  const ports = [
    ["n", Position.Top],
    ["e", Position.Right],
    ["s", Position.Bottom],
    ["w", Position.Left],
  ];
  return (
    <div className={selected ? "junction-node is-selected" : "junction-node"}>
      {ports.map(([id, pos]) => (
        <Handle key={id} type="source" position={pos} id={id} className="circuit-port" />
      ))}
    </div>
  );
}

export function PartNode({ data, selected }) {
  const kind = data?.kind;
  if (kind === "junction") return <JunctionNode selected={selected} />;
  const rot = normRot(data?.rot);
  const twoPort = kind !== "ground";
  const vertical = rot === 90 || rot === 270;
  const [n1Pos, n2Pos] = {
    0: [Position.Left, Position.Right],
    90: [Position.Top, Position.Bottom],
    180: [Position.Right, Position.Left],
    270: [Position.Bottom, Position.Top],
  }[rot];
  const valueLabel = formatPartValue(kind, data?.value, data?.unit);
  return (
    <div className={["part-node", selected ? "is-selected" : "", vertical ? "is-vertical" : ""].filter(Boolean).join(" ")}>
      {twoPort ? <Handle type="source" position={n1Pos} id="n1" className="circuit-port" /> : <Handle type="source" position={Position.Top} id="n1" className="circuit-port" />}
      <span style={{ display: "inline-flex", transform: `rotate(${rot}deg)` }}>
        <Glyph kind={kind} />
      </span>
      <span className="part-ref">{data?.refdes}</span>
      {valueLabel ? <span className="part-value">{valueLabel}</span> : null}
      {data?.diffChip ? <span className="lab-changes-chip part-diff-chip">{data.diffChip}</span> : null}
      {data?.ghost ? <span className="part-diff-ghost-tag">−</span> : null}
      {twoPort ? <Handle type="source" position={n2Pos} id="n2" className="circuit-port" /> : null}
    </div>
  );
}

export const nodeTypes = { part: PartNode };
