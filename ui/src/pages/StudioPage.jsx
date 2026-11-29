import { useEffect, useState } from "react";
import { useLayout } from "../store.js";
import { renderSlot } from "../slots/registry.js";
import { CircuitSandbox } from "../studio-engine/CircuitSandbox.jsx";
import { DCDC_PRESETS, INV_PRESETS, RECT_PRESETS, BUCK, RECT_FULL, INVERTER_H } from "../studio-engine/powerGraphs.js";
import { SyllabusStudio } from "../studio-engine/SyllabusStudio.jsx";
import { STUDIO_WORKSPACES } from "../studio-engine/catalog.js";
import { LAB_REGISTRY } from "../studio-engine/labs/registry.js";

const LAB_LOADERS = {
  rectifier: () => import("../studio-engine/labs/RectifierLab.jsx"),
  converter: () => import("../studio-engine/labs/ConverterLab.jsx"),
  idmt: () => import("../studio-engine/labs/IdmtLab.jsx"),
  lead: () => import("../studio-engine/labs/LeadLab.jsx"),
};

const PRIMARY_TABS = new Set(["control", "digital", "circuits"]);
const PRIMARY = STUDIO_WORKSPACES.filter((w) => PRIMARY_TABS.has(w.tab));
const SECONDARY = STUDIO_WORKSPACES.filter((w) => !PRIMARY_TABS.has(w.tab));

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

function StudioRow({ title, blurb, onClick }) {
  return (
    <button type="button" className="studio-syllabus-tile" onClick={onClick}>
      <strong className="studio-showcase-title">{title}</strong>
      <span className="studio-showcase-blurb">{blurb}</span>
    </button>
  );
}

function LabPane({ labId }) {
  const [ready, setReady] = useState(() => Boolean(LAB_REGISTRY.find((l) => l.id === labId)?.Component));
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (LAB_REGISTRY.find((l) => l.id === labId)?.Component) {
      setReady(true);
      return undefined;
    }
    const load = LAB_LOADERS[labId];
    if (!load) {
      setErr("unknown");
      return undefined;
    }
    let cancelled = false;
    load()
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch(() => {
        if (!cancelled) setErr("load");
      });
    return () => {
      cancelled = true;
    };
  }, [labId]);

  if (err === "unknown") return <p className="hint">Unknown lab.</p>;
  if (err) return <p className="hint">Could not load this lab.</p>;
  if (!ready) return <p className="hint">Loading lab…</p>;
  const Comp = LAB_REGISTRY.find((l) => l.id === labId)?.Component;
  if (!Comp) return <p className="hint">Unknown lab.</p>;
  return <Comp />;
}

export function StudioPage({ onNavigate }) {
  const tab = useLayout((s) => s.studioTab) || "home";
  const lab = useLayout((s) => s.studioLab);
  const studioRunId = useLayout((s) => s.studioRunId) || "";
  const setStudio = useLayout((s) => s.setStudio);

  useEffect(() => {
    // ponytail: old ?tab=diagrams bookmarks land on Studio home; diagrams live on the problem page
    if (tab === "diagrams") {
      setStudio({ tab: "home", lab: null });
      onNavigate?.({ view: "studio", tab: "home", lab: null });
    }
  }, [tab, setStudio, onNavigate]);

  function openWorkspace(workspaceTab) {
    setStudio({ tab: workspaceTab, lab: null });
    onNavigate?.({ view: "studio", tab: workspaceTab, lab: null });
  }

  const inWorkspace = tab !== "home" && tab !== "diagrams";
  const workspaceTitle =
    tab === "labs"
      ? LAB_REGISTRY.find((l) => l.id === lab)?.title || lab || "Lab"
      : STUDIO_WORKSPACES.find((w) => w.tab === tab)?.title || tab;

  return (
    <div className={`studio-page page-column${inWorkspace ? " studio-page-workspace" : " studio-home"}`}>
      {inWorkspace ? (
        <header className="studio-workspace-bar">
          <nav className="page-crumb" aria-label="Breadcrumb">
            <button type="button" className="breadcrumb-link" onClick={() => openWorkspace("home")}>
              Studio
            </button>
            <span className="breadcrumb-sep" aria-hidden>
              /
            </span>
            <span className="breadcrumb-current">{workspaceTitle}</span>
          </nav>
          <label className="studio-workspace-switch">
            <span className="visually-hidden">Switch workspace</span>
            <select
              value={PRIMARY_TABS.has(tab) || SECONDARY.some((w) => w.tab === tab) ? tab : "home"}
              onChange={(e) => openWorkspace(e.target.value)}
            >
              <option value="home">All studios</option>
              <optgroup label="Composition">
                {PRIMARY.map((w) => (
                  <option key={w.id} value={w.tab}>
                    {w.title}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Syllabus">
                {SECONDARY.map((w) => (
                  <option key={w.id} value={w.tab}>
                    {w.title}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        </header>
      ) : (
        <header className="page-header studio-home-header">
          <h1>Studio</h1>
          <p className="home-lede">Pick a canvas or a focused syllabus sim.</p>
        </header>
      )}

      {tab === "home" || tab === "diagrams" ? (
        <div className="studio-home-stack">
          <section className="studio-home-section" aria-labelledby="studio-composition-heading">
            <div className="studio-section-head">
              <h2 id="studio-composition-heading" className="studio-section-label">
                Composition
              </h2>
              <p className="hint">Wire diagrams, state machines, and circuits. Run figures live on each problem’s Diagram tab.</p>
            </div>
            <div className="studio-showcase-grid">
              {PRIMARY.map((w) => (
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
          <section className="studio-home-section" aria-labelledby="studio-syllabus-heading">
            <div className="studio-section-head">
              <h2 id="studio-syllabus-heading" className="studio-section-label">
                Syllabus
              </h2>
              <p className="hint">Sweep a parameter set and read the figure.</p>
            </div>
            <div className="studio-syllabus-grid">
              {SECONDARY.map((w) => (
                <StudioRow key={w.id} title={w.title} blurb={w.blurb} onClick={() => openWorkspace(w.tab)} />
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {tab === "control" ? (
        <div className="studio-workspace-pane">{renderSlot("control.studio", { autoBoot: true })}</div>
      ) : null}

      {tab === "digital" ? (
        <div className="studio-workspace-pane">{renderSlot("digital.studio", { autoBoot: true })}</div>
      ) : null}

      {tab === "circuits" ? (
        <div className="studio-workspace-pane studio-circuits">
          <CircuitSandbox linkedRunId={studioRunId} />
        </div>
      ) : null}

      {tab === "labs" ? (
        <div className="studio-workspace-pane studio-labs">{lab ? <LabPane labId={lab} /> : <p className="hint">Unknown lab.</p>}</div>
      ) : null}

      {tab === "dcdc" ? (
        <div className="studio-workspace-pane studio-circuits">
          <CircuitSandbox initialGraph={BUCK} presets={DCDC_PRESETS} storageKey="arc-dcdc-graph-v4" studyKind="dcdc" />
        </div>
      ) : null}

      {tab === "rectifier" ? (
        <div className="studio-workspace-pane studio-circuits">
          <CircuitSandbox
            initialGraph={RECT_FULL}
            presets={RECT_PRESETS}
            storageKey="arc-rect-graph-v4"
            studyKind="rectifier"
          />
        </div>
      ) : null}

      {tab === "inverter" ? (
        <div className="studio-workspace-pane studio-circuits">
          <CircuitSandbox
            initialGraph={INVERTER_H}
            presets={INV_PRESETS}
            storageKey="arc-inv-graph-v4"
            studyKind="inverter"
          />
        </div>
      ) : null}

      {["machine", "power", "signals", "smith", "bridge", "circuit", "timing", "meter"].includes(tab) ? (
        <SyllabusStudio kind={tab === "timing" ? "digital" : tab} />
      ) : null}
    </div>
  );
}
