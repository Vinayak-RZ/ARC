import { Waveform } from "./renderers/Waveform.jsx";

const STYLES = ["primary", "secondary", "positive", "muted-dashed"];

/** Syllabus `figures` → Waveform panels or bars. */
export function studyFigureViews(figures) {
  const views = [];
  for (const fig of figures || []) {
    if (fig?.bars?.length) {
      views.push({ kind: "bars", title: fig.title || "Harmonics", bars: fig.bars });
      continue;
    }
    const xs = fig?.x || [];
    if (!xs.length) continue;
    let series;
    if (fig.series?.length) {
      series = fig.series.map((s, i) => ({
        id: s.id || `s${i}`,
        label: s.label || s.id || "",
        style: s.style || STYLES[i % STYLES.length],
        points: xs.map((x, k) => [x, Number(s.y?.[k] ?? 0)]),
      }));
    } else if (fig.y?.length) {
      series = [
        {
          id: "y",
          label: fig.y_label || fig.title || "y",
          style: "primary",
          points: xs.map((x, i) => [x, Number(fig.y[i])]),
        },
      ];
    } else {
      continue;
    }
    views.push({
      kind: "wave",
      panel: {
        title: fig.title || "",
        x: { label: fig.x_label || "x", unit: fig.x_unit || "", scale: "linear" },
        y: { label: fig.y_label || "y", unit: fig.y_unit || "", scale: "linear" },
        series,
        markers: fig.markers || [],
      },
    });
  }
  return views;
}

function HarmonicBars({ title, bars }) {
  const max = Math.max(...bars.map((b) => Number(b.mag) || 0), 1e-9);
  const w = 320;
  const slot = w / bars.length;
  return (
    <figure className="pe-bars">
      <figcaption>
        {title} <span>peak volts, by multiple of the output frequency</span>
      </figcaption>
      <svg viewBox={`0 0 ${w} 128`} role="img" aria-label={title}>
        {bars.map((b, i) => {
          const h = (Number(b.mag) / max) * 78;
          return (
            <g key={b.h}>
              <rect
                x={i * slot + 10}
                y={104 - h}
                width={Math.max(8, slot - 20)}
                height={h}
                fill="var(--ee-color-primary)"
              />
              <text x={i * slot + slot / 2} y={99 - h} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ee-color-ink)">
                {Number(b.mag).toFixed(1)}
              </text>
              <text x={i * slot + slot / 2} y={120} textAnchor="middle" fontSize="11" fill="var(--ee-color-body)">
                {b.h}×
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export function StudyFigures({ figures }) {
  const views = studyFigureViews(figures);
  if (!views.length) return null;
  return (
    <div className="pe-figure-stack">
      {views.map((view, i) => {
        if (view.kind === "bars") return <HarmonicBars key={`bars-${i}`} title={view.title} bars={view.bars} />;
        return <Waveform key={view.panel?.title || i} panel={view.panel} />;
      })}
    </div>
  );
}
