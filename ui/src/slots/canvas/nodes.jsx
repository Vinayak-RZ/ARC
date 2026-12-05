import { Handle, Position } from "@xyflow/react";
import { normRot } from "./graph.js";
import { formatSchematicValue } from "../../studio-engine/circuit/circuitUnits.js";

const STROKE = { fill: "none", stroke: "currentColor", strokeWidth: 1.85, strokeLinecap: "round", strokeLinejoin: "round" };

function Glyph({ kind }) {
  if (kind === "capacitor") {
    return (
      <svg width="68" height="32" viewBox="0 0 68 32" aria-hidden="true">
        <path d="M0 16 H29 M39 16 H68 M29 4 V28 M39 4 V28" {...STROKE} />
      </svg>
    );
  }
  if (kind === "inductor") {
    return (
      <svg width="80" height="28" viewBox="0 0 80 28" aria-hidden="true">
        <path
          d="M0 18 H14 A6.5 6.5 0 0 1 27 18 A6.5 6.5 0 0 1 40 18 A6.5 6.5 0 0 1 53 18 A6.5 6.5 0 0 1 66 18 H80"
          {...STROKE}
        />
      </svg>
    );
  }
  if (kind === "source_v") {
    return (
      <svg width="44" height="64" viewBox="0 0 44 64" aria-hidden="true">
        <path d="M22 0 V12" {...STROKE} />
        <circle cx="22" cy="32" r="17" {...STROKE} />
        <path d="M22 22 V28 M19 25 H25" {...STROKE} />
        <path d="M19 39 H25" {...STROKE} />
        <path d="M22 52 V64" {...STROKE} />
      </svg>
    );
  }
  if (kind === "source_i") {
    return (
      <svg width="44" height="64" viewBox="0 0 44 64" aria-hidden="true">
        <path d="M22 0 V12" {...STROKE} />
        <circle cx="22" cy="32" r="17" {...STROKE} />
        <path d="M22 20 V42 M18 36 L22 42 L26 36" {...STROKE} />
        <path d="M22 52 V64" {...STROKE} />
      </svg>
    );
  }
  if (kind === "diode") {
    return (
      <svg width="56" height="28" viewBox="0 0 56 28" aria-hidden="true">
        <path d="M0 14 H16 L36 4 V24 L16 14 H0 M36 4 V24 M36 14 H56" {...STROKE} />
      </svg>
    );
  }
  if (kind === "switch") {
    return (
      <svg width="64" height="28" viewBox="0 0 64 28" aria-hidden="true">
        <path d="M0 20 H16 M48 8 H64" {...STROKE} />
        <circle cx="16" cy="20" r="2.2" fill="currentColor" />
        <circle cx="48" cy="8" r="2.2" fill="currentColor" />
        <path d="M16 20 L46 9" {...STROKE} />
      </svg>
    );
  }
  if (kind === "ground") {
    return (
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <path d="M18 0 V16 M5 16 H31 M8 22 H28 M12 28 H24" {...STROKE} />
      </svg>
    );
  }
  // resistor
  return (
    <svg width="80" height="28" viewBox="0 0 80 28" aria-hidden="true">
      <path d="M0 14 H14 L20 6 L32 22 L44 6 L56 22 L62 14 H80" {...STROKE} />
    </svg>
  );
}

function labelSide(kind, rot) {
  if (kind === "ground" || kind === "source_v" || kind === "source_i") return "right";
  if (kind === "capacitor" && (rot === 90 || rot === 270)) return "right";
  return "above";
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
  // source_v / source_i SVG is drawn vertical (n1 top); keep glyph upright when rot=90
  const glyphRot = kind === "source_v" || kind === "source_i" ? (rot === 0 ? -90 : rot === 180 ? 90 : rot === 270 ? 180 : 0) : rot;
  const [n1Pos, n2Pos] = {
    0: [Position.Left, Position.Right],
    90: [Position.Top, Position.Bottom],
    180: [Position.Right, Position.Left],
    270: [Position.Bottom, Position.Top],
  }[rot];
  const showValue = data?.showValue !== false;
  const showUnits = data?.showUnits !== false;
  const valueLabel = formatSchematicValue(kind, data?.value, {
    showValue,
    showUnits,
    stepSource: Boolean(data?.stepSource),
  });
  const refLabel = data?.displayLabel || data?.refdes;
  const side = labelSide(kind, rot);
  return (
    <div
      className={[
        "part-node",
        "is-schematic",
        selected ? "is-selected" : "",
        vertical ? "is-vertical" : "",
        side === "right" ? "label-right" : "label-above",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {twoPort ? (
        <Handle type="source" position={n1Pos} id="n1" className="circuit-port" />
      ) : (
        <Handle type="source" position={Position.Top} id="n1" className="circuit-port" />
      )}
      <span className="part-glyph" style={{ display: "inline-flex", transform: `rotate(${glyphRot}deg)` }}>
        <Glyph kind={kind} />
      </span>
      <span className="part-labels">
        {refLabel ? <span className="part-ref">{refLabel}</span> : null}
        {valueLabel ? <span className="part-value">{valueLabel}</span> : null}
      </span>
      {data?.diffChip ? <span className="lab-changes-chip part-diff-chip">{data.diffChip}</span> : null}
      {data?.ghost ? <span className="part-diff-ghost-tag">−</span> : null}
      {twoPort ? <Handle type="source" position={n2Pos} id="n2" className="circuit-port" /> : null}
    </div>
  );
}

export const nodeTypes = { part: PartNode };
