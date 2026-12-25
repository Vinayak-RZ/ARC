import { useId } from "react";
import { GRID, shapeOf } from "../geometry/shapes.js";
import { layoutDrawing } from "../geometry/layout.js";

const LINE = { fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinejoin: "round" };
const SCALE = 1.25;
const KINDS = { schematic: "Circuit", block: "Block diagram", oneline: "One-line diagram" };

function Words({ x = 0, y = 0, size = 13, anchor = "middle", weight, fill = "currentColor", children }) {
  return (
    <text x={x} y={y} textAnchor={anchor} dominantBaseline="central" fontSize={size} fontWeight={weight} fill={fill}>
      {children}
    </text>
  );
}

/** The words and signs inside a symbol. They stay upright when the symbol is turned. */
function Marks({ part, shape }) {
  if (part.type === "block") {
    const lines = [part.label, part.value].filter(Boolean);
    return lines.map((line, i) => (
      <Words key={line} y={(i - (lines.length - 1) / 2) * 17} weight={i ? 600 : undefined}>{line}</Words>
    ));
  }
  return (
    <>
      {shape.marks ? <path d="M -8 0 C -4 -11 4 11 8 0" {...LINE} /> : null}
      {part.mark ? <Words size={12} weight={600}>{part.mark}</Words> : null}
      {Object.entries(part.signs || {}).map(([pin, sign]) => (
        <Words key={pin} x={shape.pins[pin][0] * 22} y={shape.pins[pin][1] * 22}>{sign}</Words>
      ))}
    </>
  );
}

function Part({ part }) {
  const shape = shapeOf(part);
  const tone = part.type === "fault" ? "var(--ee-semantic-down)" : part.unknown ? "var(--ee-color-primary)" : "var(--ee-color-ink)";
  return (
    <g data-part={part.id} transform={`translate(${part.at[0] * GRID} ${part.at[1] * GRID})`} style={{ color: tone }}>
      <g transform={`rotate(${part.rot || 0})`}>
        {shape.strokes.map((d) => <path key={d} d={d} {...LINE} />)}
        {shape.bar ? <path d={shape.bar} {...LINE} strokeWidth={5} /> : null}
        {(shape.fills || []).map((d) => <path key={d} d={d} fill="currentColor" />)}
      </g>
      {shape.open ? <circle r={3.5} fill="var(--ee-color-surface-card)" stroke="currentColor" strokeWidth={1.75} /> : null}
      <Marks part={part} shape={shape} />
    </g>
  );
}

/** One drawing: a circuit, a block diagram or a one-line diagram. All three are parts joined by wires. */
export function Schematic({ panel }) {
  const arrow = `se-arrow-${useId().replace(/\W/g, "")}`;
  const { parts, wires, dots, labels, box } = layoutDrawing(panel);
  const words = labels.map((l) => l.text).join(", ");
  return (
    <div className="se-drawing">
      <svg
        className={`se-${panel.kind}`}
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        width={Math.round(box.w * SCALE)}
        style={{ minWidth: Math.round(box.w * 0.85) }}
        role="img"
        aria-label={`${panel.title || KINDS[panel.kind]}${words ? `: ${words}` : ""}`}
      >
        <defs>
          <marker id={arrow} markerWidth="7" markerHeight="7" refX="6.5" refY="3" orient="auto">
            <path d="M0,0 L6.5,3 L0,6 Z" fill="currentColor" />
          </marker>
        </defs>
        <g className="se-wires" style={{ color: "var(--ee-color-ink)" }}>
          {wires.map((w) =>
            w.points ? (
              <path
                key={`${w.from} ${w.to}`}
                data-from={w.from}
                data-to={w.to}
                d={w.points.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ")}
                {...LINE}
                strokeDasharray={w.dashed ? "5 4" : undefined}
                markerEnd={w.arrow ? `url(#${arrow})` : undefined}
              />
            ) : null,
          )}
          {dots.map((p) => <circle key={`${p.x} ${p.y}`} cx={p.x} cy={p.y} r={3.5} fill="currentColor" />)}
        </g>
        {parts.map((p) => <Part key={p.id} part={p} />)}
        {labels.map((l) => (
          <Words key={`${l.id} ${l.text}`} x={l.x} y={l.y} anchor={l.anchor} weight={l.asked ? 700 : 500} fill={l.asked ? "var(--ee-color-primary-ink)" : "var(--ee-color-ink)"}>
            {l.text}
          </Words>
        ))}
      </svg>
    </div>
  );
}
