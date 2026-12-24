import { useMemo, useState } from "react";
import {
  Activity,
  AudioWaveform,
  Clock,
  CircleDot,
  FunctionSquare,
  Gauge,
  Layers,
  LineChart,
  PlusCircle,
  Sigma,
  SlidersHorizontal,
  Triangle,
  Waves,
  Zap,
  Filter,
  ChevronsRight,
  ChevronsLeft,
  Scissors,
} from "lucide-react";

const ICONS = {
  step: CircleDot,
  ramp: LineChart,
  sine: Waves,
  gain: Triangle,
  sum: PlusCircle,
  transfer_function: FunctionSquare,
  transfer: FunctionSquare,
  pid: SlidersHorizontal,
  lead: ChevronsRight,
  lag: ChevronsLeft,
  lead_lag: Filter,
  integrator: Sigma,
  derivative: Activity,
  saturation: Scissors,
  delay: Clock,
  scope: AudioWaveform,
  plant_first_order: Zap,
  plant_dc_motor: Gauge,
  plant_agc_area: Layers,
};

// Section order and membership. Anything the server adds that is not listed lands in "Other".
const SECTIONS = [
  { label: "Sources", types: ["step", "ramp", "sine"] },
  { label: "Junctions", types: ["sum"] },
  { label: "Controllers", types: ["gain", "pid", "lead", "lag", "lead_lag"] },
  { label: "Linear", types: ["transfer_function", "integrator", "derivative", "delay"] },
  { label: "Plants", types: ["plant_dc_motor", "plant_first_order", "plant_agc_area"] },
  { label: "Nonlinear", types: ["saturation"] },
  { label: "Sinks", types: ["scope"] },
];

export function StudioPalette({ groups, onAdd }) {
  const [q, setQ] = useState("");
  const items = useMemo(() => (groups || []).flatMap((g) => g.items || []), [groups]);
  const sections = useMemo(() => {
    const t = q.trim().toLowerCase();
    const match = (i) => !t || i.label.toLowerCase().includes(t) || i.type.toLowerCase().includes(t);
    const byType = new Map(items.map((i) => [i.type, i]));
    const known = new Set(SECTIONS.flatMap((s) => s.types));
    const out = SECTIONS.map((s) => ({
      label: s.label,
      items: s.types.map((ty) => byType.get(ty)).filter((i) => i && match(i)),
    }));
    out.push({ label: "Other", items: items.filter((i) => !known.has(i.type) && match(i)) });
    return out.filter((s) => s.items.length);
  }, [items, q]);
  return (
    <aside className="studio-palette studio-palette-pane" aria-label="Block palette">
      <input
        className="studio-palette-search"
        type="search"
        placeholder="Search blocks"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="studio-palette-sections">
        {sections.map((s) => (
          <section key={s.label} className="studio-palette-section" aria-label={s.label}>
            <h4 className="studio-palette-section-label">{s.label}</h4>
            <ul className="studio-palette-rows">
              {s.items.map((item) => {
                const Icon = ICONS[item.type] || FunctionSquare;
                return (
                  <li key={item.type}>
                    <button
                      type="button"
                      className="studio-palette-row"
                      draggable
                      aria-label={item.label}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("application/control-studio-block", JSON.stringify(item));
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => onAdd?.(item)}
                    >
                      <Icon size={16} strokeWidth={1.6} aria-hidden />
                      <span>{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </aside>
  );
}
