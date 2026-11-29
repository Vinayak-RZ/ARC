import { Waveform } from "./renderers/Waveform.jsx";

const STYLES = ["primary", "secondary", "positive", "muted-dashed"];

/** Syllabus `figures` → Waveform panels, bars, or a named diagram. */
export function studyFigureViews(figures) {
  const views = [];
  for (const fig of figures || []) {
    if (fig?.diagram) {
      views.push({ kind: fig.diagram, title: fig.title || "", fig });
      continue;
    }
    if (fig?.vectors?.length) {
      views.push({ kind: "phasor", title: fig.title || "Phasor", vectors: fig.vectors });
      continue;
    }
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

function PhasorPlot({ title, vectors }) {
  const scale = Math.max(...vectors.map((v) => Math.hypot(v.re, v.im)), 1);
  return (
    <figure className="pe-diagram">
      <figcaption>{title}</figcaption>
      <svg viewBox="0 0 320 240" role="img" aria-label={title}>
        <line x1="40" y1="120" x2="300" y2="120" stroke="var(--ee-color-hairline)" />
        <line x1="40" y1="20" x2="40" y2="220" stroke="var(--ee-color-hairline)" />
        {vectors.map((v) => {
          const x2 = 40 + (v.re / scale) * 200;
          const y2 = 120 - (v.im / scale) * 90;
          return (
            <g key={v.name}>
              <line x1="40" y1="120" x2={x2} y2={y2} stroke="var(--ee-color-primary)" strokeWidth="2" />
              <text x={x2 + 6} y={y2} fontSize="12" fill="var(--ee-color-ink)">
                {v.name}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

function SmithChart({ title, gr, gi }) {
  const cx = 160;
  const cy = 150;
  const R = 120;
  const rings = [0.2, 0.5, 1, 2];
  return (
    <figure className="pe-diagram">
      <figcaption>{title}</figcaption>
      <svg viewBox="0 0 320 300" role="img" aria-label={title}>
        <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--ee-color-hairline)" />
        {rings.map((r) => {
          const radius = R / (1 + r);
          const ccx = cx + (R * r) / (1 + r);
          return <circle key={r} cx={ccx} cy={cy} r={radius} fill="none" stroke="var(--ee-color-hairline)" />;
        })}
        <line x1={cx - R} y1={cy} x2={cx + R} y2={cy} stroke="var(--ee-color-muted)" />
        <circle cx={cx + gr * R} cy={cy - gi * R} r="5" fill="var(--ee-color-primary)" />
        <text x={cx + gr * R + 8} y={cy - gi * R} fontSize="12" fill="var(--ee-color-ink)">
          ZL
        </text>
      </svg>
    </figure>
  );
}

function OneLine({ fig }) {
  return (
    <figure className="pe-diagram">
      <figcaption>Two-bus</figcaption>
      <svg viewBox="0 0 420 140" role="img" aria-label="Two-bus one-line">
        <circle cx="50" cy="70" r="22" fill="none" stroke="var(--ee-color-ink)" strokeWidth="1.5" />
        <text x="50" y="74" textAnchor="middle" fontSize="11" fill="var(--ee-color-ink)">
          G
        </text>
        <line x1="72" y1="70" x2="250" y2="70" stroke="var(--ee-color-ink)" strokeWidth="2" />
        <text x="150" y="58" textAnchor="middle" fontSize="11" fill="var(--ee-color-body)">
          {Number(fig.r_ohm).toFixed(2)} + j{Number(fig.x_ohm).toFixed(2)} Ω
        </text>
        <line x1="250" y1="48" x2="250" y2="92" stroke="var(--ee-color-ink)" strokeWidth="3" />
        <line x1="250" y1="70" x2="330" y2="70" stroke="var(--ee-color-ink)" />
        <polygon points="330,70 318,64 318,76" fill="var(--ee-color-ink)" />
        <text x="50" y="112" textAnchor="middle" fontSize="12" fill="var(--ee-color-ink)">
          {Number(fig.vs_kv).toFixed(2)} kV
        </text>
        <text x="250" y="112" textAnchor="middle" fontSize="12" fill="var(--ee-color-primary)">
          {Number(fig.vr_kv).toFixed(2)} kV
        </text>
        <text x="360" y="74" fontSize="12" fill="var(--ee-color-body)">
          {Number(fig.p_mw).toFixed(2)} MW
        </text>
      </svg>
    </figure>
  );
}

function BridgeDiagram({ fig }) {
  const arms = fig.arms || [];
  const spots = [
    [160, 36],
    [250, 110],
    [70, 110],
    [160, 184],
  ];
  return (
    <figure className="pe-diagram">
      <figcaption>
        {fig.unknown_name} = {Number(fig.unknown).toPrecision(4)}
      </figcaption>
      <svg viewBox="0 0 320 220" role="img" aria-label="Bridge">
        <polygon points="160,28 268,120 160,212 52,120" fill="none" stroke="var(--ee-color-ink)" />
        {arms.map((arm, i) => (
          <text key={arm[0]} x={spots[i][0]} y={spots[i][1]} textAnchor="middle" fontSize="12" fill="var(--ee-color-ink)">
            {arm[0]} {Number(arm[1]).toPrecision(3)}
          </text>
        ))}
      </svg>
    </figure>
  );
}

function MeterSketch({ fig }) {
  const shunt = fig.kind === "ammeter_shunt";
  return (
    <figure className="pe-diagram">
      <figcaption>{shunt ? "Ammeter shunt" : "Voltmeter multiplier"}</figcaption>
      <svg viewBox="0 0 360 120" role="img" aria-label={fig.title}>
        <circle cx="180" cy="60" r="28" fill="none" stroke="var(--ee-color-ink)" />
        <text x="180" y="64" textAnchor="middle" fontSize="12" fill="var(--ee-color-ink)">
          Rm {Number(fig.rm).toPrecision(3)}
        </text>
        {shunt ? (
          <>
            <line x1="40" y1="32" x2="320" y2="32" stroke="var(--ee-color-primary)" strokeWidth="2" />
            <text x="180" y="24" textAnchor="middle" fontSize="12" fill="var(--ee-color-primary)">
              Rsh {Number(fig.r_ext).toPrecision(3)} Ω
            </text>
            <line x1="152" y1="32" x2="152" y2="60" stroke="var(--ee-color-ink)" />
            <line x1="208" y1="32" x2="208" y2="60" stroke="var(--ee-color-ink)" />
          </>
        ) : (
          <>
            <line x1="40" y1="60" x2="140" y2="60" stroke="var(--ee-color-primary)" strokeWidth="2" />
            <text x="90" y="48" textAnchor="middle" fontSize="12" fill="var(--ee-color-primary)">
              Rs {Number(fig.r_ext).toPrecision(3)}
            </text>
            <line x1="208" y1="60" x2="320" y2="60" stroke="var(--ee-color-ink)" />
          </>
        )}
      </svg>
    </figure>
  );
}

function StemRows({ title, rows }) {
  return (
    <figure className="pe-diagram pe-stems">
      <figcaption>{title}</figcaption>
      {rows.map((row) => {
        const max = Math.max(...row.y.map((v) => Math.abs(v)), 1);
        return (
          <div key={row.label} className="pe-stem-row">
            <span>{row.label}</span>
            <svg viewBox={`0 0 ${Math.max(row.y.length * 28, 80)} 48`} role="img" aria-label={row.label}>
              {row.y.map((v, i) => {
                const h = (Math.abs(v) / max) * 28;
                return (
                  <g key={i}>
                    <line x1={16 + i * 28} y1={40} x2={16 + i * 28} y2={40 - h} stroke="var(--ee-color-primary)" />
                    <circle cx={16 + i * 28} cy={40 - h} r="3" fill="var(--ee-color-primary)" />
                    <text x={16 + i * 28} y={12} textAnchor="middle" fontSize="10" fill="var(--ee-color-body)">
                      {Number(v).toPrecision(2)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        );
      })}
    </figure>
  );
}

function HarmonicBars({ title, bars }) {
  const max = Math.max(...bars.map((b) => Number(b.mag) || 0), 1e-9);
  const w = 320;
  const slot = w / bars.length;
  return (
    <figure className="pe-bars">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${w} 128`} role="img" aria-label={title}>
        {bars.map((b, i) => {
          const h = (Number(b.mag) / max) * 88;
          return (
            <g key={b.h}>
              <rect
                x={i * slot + 10}
                y={104 - h}
                width={Math.max(8, slot - 20)}
                height={h}
                fill="var(--ee-color-primary)"
              />
              <text x={i * slot + slot / 2} y={120} textAnchor="middle" fontSize="11" fill="var(--ee-color-body)">
                {b.h}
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
        if (view.kind === "phasor") return <PhasorPlot key={`ph-${i}`} title={view.title} vectors={view.vectors} />;
        if (view.kind === "smith") return <SmithChart key="smith" title={view.title} gr={view.fig.gr} gi={view.fig.gi} />;
        if (view.kind === "oneline") return <OneLine key="oneline" fig={view.fig} />;
        if (view.kind === "bridge") return <BridgeDiagram key="bridge" fig={view.fig} />;
        if (view.kind === "meter") return <MeterSketch key="meter" fig={view.fig} />;
        if (view.kind === "stems") return <StemRows key="stems" title={view.title} rows={view.fig.rows || []} />;
        return <Waveform key={view.panel?.title || i} panel={view.panel} />;
      })}
    </div>
  );
}
