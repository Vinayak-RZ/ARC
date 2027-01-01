import { useEffect } from "react";
import { Handle, Position, useUpdateNodeInternals } from "@xyflow/react";
import { normRot } from "./graph.js";
import { formatSchematicValue } from "../../studio-engine/circuit/circuitUnits.js";
import { LivePart, isLamp } from "../../studio-engine/circuit/LivePart.jsx";
import { useLive } from "../../studio-engine/circuit/liveStore.js";

const STROKE = { fill: "none", stroke: "currentColor", strokeWidth: 1.85, strokeLinecap: "round", strokeLinejoin: "round" };

/** Intrinsic SVG size [w, h] before rotation. */
const GLYPH_SIZE = {
  resistor: [80, 28],
  capacitor: [68, 32],
  inductor: [80, 28],
  diode: [56, 28],
  switch: [64, 28],
  source_v: [44, 64],
  source_i: [44, 64],
  ground: [36, 36],
};

/** Layout box after CSS rotation so handles sit on visual terminals. */
export function schematicLayoutSize(kind, rot) {
  const [bw, bh] = GLYPH_SIZE[kind] || [80, 28];
  const r = normRot(rot);
  if (kind === "source_v" || kind === "source_i") {
    // Drawn vertical; rot=0 applies -90° so the visual is horizontal.
    return r === 0 || r === 180 ? { w: bh, h: bw } : { w: bw, h: bh };
  }
  if (kind === "ground") return { w: bw, h: bh };
  return r === 90 || r === 270 ? { w: bh, h: bw } : { w: bw, h: bh };
}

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
        {/* Lead on mid-line (y=14) so Left/Right handles meet the tips. */}
        <path
          d="M0 14 H14 A6.5 6.5 0 0 1 27 14 A6.5 6.5 0 0 1 40 14 A6.5 6.5 0 0 1 53 14 A6.5 6.5 0 0 1 66 14 H80"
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
        {/* Open switch still terminates on the mid-line for handle alignment. */}
        <path d="M0 14 H16 M48 14 H64" {...STROKE} />
        <circle cx="16" cy="14" r="2.2" fill="currentColor" />
        <circle cx="48" cy="14" r="2.2" fill="currentColor" />
        <path d="M16 14 L46 6" {...STROKE} />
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
  return (
    <svg width="80" height="28" viewBox="0 0 80 28" aria-hidden="true">
      <path d="M0 14 H14 L20 6 L32 22 L44 6 L56 22 L62 14 H80" {...STROKE} />
    </svg>
  );
}

function labelSide(kind, rot) {
  if (kind === "ground" || kind === "source_v" || kind === "source_i") return "right";
  if (rot === 90 || rot === 270) return "right"; // above would sit on the wire
  return "above";
}

function portSideClass(pos) {
  if (pos === Position.Left) return "is-left";
  if (pos === Position.Right) return "is-right";
  if (pos === Position.Top) return "is-top";
  return "is-bottom";
}

/** 1×1 attach point — RF edges bind to handle bounds; larger handles leave a gap. */
const ATTACH = { width: 1, height: 1, minWidth: 1, minHeight: 1 };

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
        <Handle key={id} type="source" position={pos} id={id} className="circuit-port" style={ATTACH} />
      ))}
    </div>
  );
}

function SchematicPartNode({ id, data, selected }) {
  const kind = data?.kind;
  const bench = useLive((s) => s.bench); // only the Circuit Studio draws parts alive
  const updateNodeInternals = useUpdateNodeInternals();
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
  const box = schematicLayoutSize(kind, rot);
  const showValue = data?.showValue !== false;
  const showUnits = data?.showUnits !== false;
  const valueLabel = formatSchematicValue(kind, data?.value, {
    showValue,
    showUnits,
    stepSource: Boolean(data?.stepSource),
  });
  const refLabel = data?.displayLabel || data?.refdes;
  const side = labelSide(kind, rot);

  useEffect(() => {
    if (id) updateNodeInternals(id);
  }, [id, rot, kind, box.w, box.h, updateNodeInternals]);

  return (
    <div
      className={[
        "part-node",
        "is-schematic",
        selected ? "is-selected" : "",
        vertical ? "is-vertical" : "",
        side === "right" ? "label-right" : "label-above",
        bench && isLamp(data) ? "is-lamp" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ width: box.w, height: box.h }}
    >
      {twoPort ? (
        <Handle type="source" position={n1Pos} id="n1" className="circuit-port" style={ATTACH} />
      ) : (
        <Handle type="source" position={Position.Top} id="n1" className="circuit-port" style={ATTACH} />
      )}
      {/* Decorative rings — edges attach to 1px handles, not these. */}
      <span className={`cs-port-mark ${portSideClass(twoPort ? n1Pos : Position.Top)}`} aria-hidden />
      {twoPort ? <span className={`cs-port-mark ${portSideClass(n2Pos)}`} aria-hidden /> : null}
      <span
        className="part-glyph"
        style={{
          display: "flex",
          width: box.w,
          height: box.h,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <span style={{ display: "inline-flex", transform: `rotate(${glyphRot}deg)` }}>
          {bench ? <LivePart id={id} data={data} /> : <Glyph kind={kind} />}
        </span>
      </span>
      <span className="part-labels">
        {refLabel ? <span className="part-ref">{refLabel}</span> : null}
        {valueLabel ? <span className="part-value">{valueLabel}</span> : null}
      </span>
      {data?.diffChip ? <span className="lab-changes-chip part-diff-chip">{data.diffChip}</span> : null}
      {data?.ghost ? <span className="part-diff-ghost-tag">−</span> : null}
      {twoPort ? <Handle type="source" position={n2Pos} id="n2" className="circuit-port" style={ATTACH} /> : null}
    </div>
  );
}

export function PartNode(props) {
  if (props.data?.kind === "junction") return <JunctionNode selected={props.selected} />;
  return <SchematicPartNode {...props} />;
}

export const nodeTypes = { part: PartNode };
