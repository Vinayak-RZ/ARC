import { useReactFlow, useStore } from "@xyflow/react";
import { Maximize2, Minus, Plus } from "lucide-react";

export function CircuitZoomCluster() {
  const { zoomIn, zoomOut, fitView, setViewport, getViewport } = useReactFlow();
  const zoom = useStore((s) => s.transform[2] || 1);
  const pct = Math.round(zoom * 100);

  return (
    <div className="cs-zoom-cluster" aria-label="Zoom">
      <button
        type="button"
        className="cs-zoom-fit"
        title="Fit"
        aria-label="Fit view"
        onClick={() => fitView({ padding: 0.22, duration: 150 })}
      >
        <Maximize2 size={15} strokeWidth={1.75} aria-hidden />
      </button>
      <div className="cs-zoom-group">
        <button type="button" aria-label="Zoom out" onClick={() => zoomOut({ duration: 120 })}>
          <Minus size={14} strokeWidth={1.75} aria-hidden />
        </button>
        <button
          type="button"
          className="cs-zoom-pct"
          title="Reset zoom"
          onClick={() => {
            const vp = getViewport();
            setViewport({ ...vp, zoom: 1 }, { duration: 120 });
          }}
        >
          {pct}%
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => zoomIn({ duration: 120 })}>
          <Plus size={14} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
    </div>
  );
}
