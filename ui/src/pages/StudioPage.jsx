import { useEffect, useState } from "react";
import { useLayout } from "../store.js";
import { renderSlot } from "../slots/registry.js";
import { DiagramView } from "../studio-engine/DiagramView.jsx";
import { CircuitSandbox } from "../studio-engine/CircuitSandbox.jsx";
import { SyllabusStudio } from "../studio-engine/SyllabusStudio.jsx";
import { LAB_CATEGORIES, STUDIO_WORKSPACES } from "../studio-engine/catalog.js";
import { LAB_REGISTRY } from "../studio-engine/labs/registry.js";
import "../studio-engine/labs/RectifierLab.jsx";
import "../studio-engine/labs/ConverterLab.jsx";
import "../studio-engine/labs/IdmtLab.jsx";
import "../studio-engine/labs/LeadLab.jsx";

function StudioCard({ title, blurb, preview, tag, onClick }) {
  return (
    <button type="button" className="studio-showcase-card" onClick={onClick}>
      <span className="studio-showcase-preview" aria-hidden="true">
        {preview ? (
          <img src={preview} alt="" loading="lazy" decoding="async" />
        ) : (
          <span className="studio-showcase-preview-fallback" />
        )}
      </span>
      <span className="studio-showcase-body">
        {tag ? <span className="studio-showcase-tag">{tag}</span> : null}
        <strong className="studio-showcase-title">{title}</strong>
        <span className="studio-showcase-blurb">{blurb}</span>
      </span>
    </button>
  );
}

export function StudioPage({ onNavigate }) {
  const tab = useLayout((s) => s.studioTab) || "home";
  const lab = useLayout((s) => s.studioLab);
  const studioRunId = useLayout((s) => s.studioRunId) || "";
  const setStudio = useLayout((s) => s.setStudio);
  const [runs, setRuns] = useState([]);
  const [selected, setSelected] = useState("");
  const [diagram, setDiagram] = useState(null);

  useEffect(() => {
    if (tab !== "diagrams") return undefined;
    let cancelled = false;
    fetch("/api/runs")
      .then((r) => r.json())
      .then(async (d) => {
        const list = (d.runs || []).slice(0, 20);
        const withDiagram = [];
        for (const r of list) {
          try {
            const body = await fetch(`/api/runs/${r.id}`).then((x) => x.json());
            if (body?.diagram?.panels?.length) withDiagram.push({ id: r.id, title: r.title || r.id, diagram: body.diagram });
          } catch {
            /* skip */
          }
        }
        if (!cancelled) {
          setRuns(withDiagram);
          if (withDiagram.length && !selected) {
            setSelected(withDiagram[0].id);
            setDiagram(withDiagram[0].diagram);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setRuns([]);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, selected]);

  function openWorkspace(workspaceTab) {
    setStudio({ tab: workspaceTab, lab: null });
    onNavigate?.({ view: "studio", tab: workspaceTab, lab: null });
  }

  function openSimLab(labId) {
    setStudio({ tab: "labs", lab: labId });
    onNavigate?.({ view: "studio", tab: "labs", lab: labId });
  }

  function selectRun(id) {
    setSelected(id);
    const hit = runs.find((r) => r.id === id);
    setDiagram(hit?.diagram || null);
  }

  function exportSvg() {
    const svg = document.querySelector(".se-diagram-view svg");
    if (!svg) return;
    const clone = svg.cloneNode(true);
    const style = getComputedStyle(document.documentElement);
    const colors = ["--ee-color-ink", "--ee-color-body", "--ee-color-primary", "--ee-color-muted", "--ee-color-surface-card", "--ee-color-hairline", "--ee-color-copper", "--ee-semantic-up", "--ee-semantic-down", "--ee-color-primary-tint", "--ee-color-primary-ink"];
    let css = ":root{";
    for (const c of colors) css += `${c}:${style.getPropertyValue(c)};`;
    css += "}";
    const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
    styleEl.textContent = css;
    clone.insertBefore(styleEl, clone.firstChild);
    const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "arc-diagram.svg";
    a.click();
    URL.revokeObjectURL(url);
  }

  const SimLab = lab ? LAB_REGISTRY.find((l) => l.id === lab)?.Component : null;
  const inWorkspace = tab !== "home";

  return (
    <div className={`studio-page page-column${inWorkspace ? " studio-page-workspace" : " studio-home"}`}>
      {inWorkspace ? null : (
        <header className="page-header studio-home-header">
          <h1>Studio</h1>
          <p className="home-lede">Open a composition studio or a teaching laboratory. Studios are canvases; laboratories are focused sims you can sweep.</p>
        </header>
      )}

      {tab === "home" ? (
        <>
          <section className="home-section studio-home-section">
            <div className="studio-section-head">
              <h2>Studios</h2>
              <p className="hint">Interactive canvases for blocks, logic, circuits, and solved-run diagrams.</p>
            </div>
            <div className="studio-showcase-grid">
              {STUDIO_WORKSPACES.map((w) => (
                <StudioCard
                  key={w.id}
                  title={w.title}
                  blurb={w.blurb}
                  preview={w.preview}
                  onClick={() => openWorkspace(w.tab)}
                />
              ))}
            </div>
          </section>
          <section className="home-section studio-home-section">
            <div className="studio-section-head">
              <h2>Simulation laboratories</h2>
              <p className="hint">One lab per family — pick topology and parameters inside.</p>
            </div>
            <div className="studio-lab-grid">
              {LAB_CATEGORIES.map((l) => (
                <StudioCard
                  key={l.id}
                  title={l.title}
                  blurb={l.blurb}
                  preview={l.preview}
                  tag={l.tag}
                  onClick={() => openSimLab(l.labId)}
                />
              ))}
            </div>
          </section>
        </>
      ) : null}

      {tab === "control" ? (
        <div className="studio-workspace-pane">
          {renderSlot("control.studio", { autoBoot: true })}
        </div>
      ) : null}

      {tab === "digital" ? (
        <div className="studio-workspace-pane">
          {renderSlot("digital.studio", { autoBoot: true })}
        </div>
      ) : null}

      {tab === "circuits" ? (
        <div className="studio-workspace-pane studio-circuits">
          <CircuitSandbox linkedRunId={studioRunId} />
        </div>
      ) : null}

      {tab === "diagrams" ? (
        <div className="studio-workspace-pane studio-diagrams">
          {!runs.length ? (
            <p className="hint">Solve a problem to see its diagram here.</p>
          ) : (
            <>
              <div className="studio-diagrams-toolbar">
                <label>
                  Run{" "}
                  <select value={selected} onChange={(e) => selectRun(e.target.value)}>
                    {runs.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="button-secondary" onClick={exportSvg}>
                  Export SVG
                </button>
              </div>
              {diagram ? <DiagramView diagram={diagram} /> : null}
            </>
          )}
        </div>
      ) : null}

      {tab === "labs" ? (
        <div className="studio-workspace-pane studio-labs">
          {SimLab ? <SimLab /> : <p className="hint">Unknown lab.</p>}
        </div>
      ) : null}

      {["dcdc", "rectifier", "inverter", "machine", "power", "signals", "smith", "bridge"].includes(tab) ? (
        <SyllabusStudio kind={tab} />
      ) : null}
    </div>
  );
}
