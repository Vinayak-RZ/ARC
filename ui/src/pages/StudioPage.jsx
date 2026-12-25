import { useEffect, useState } from "react";
import { ArrowRight, AudioWaveform, Binary, CircuitBoard, SlidersHorizontal } from "lucide-react";
import { useLayout } from "../store.js";
import { PageHeader } from "../components/PageHeader.jsx";
import { renderSlot } from "../slots/registry.js";
import { CircuitSandbox } from "../studio-engine/CircuitSandbox.jsx";
import { DCDC_PRESETS, INV_PRESETS, RECT_PRESETS, BUCK, RECT_FULL, INVERTER_H } from "../studio-engine/powerGraphs.js";
import { Bench } from "../studio-engine/bench/Bench.jsx";
import { BENCH } from "../studio-engine/bench/fields.js";
import { STUDIO_WORKSPACES } from "../studio-engine/catalog.js";
import { LAB_REGISTRY, LAB_TITLES } from "../studio-engine/labs/registry.js";
import { bcSubject } from "../bcSubject.js";

const LAB_LOADERS = {
  rectifier: () => import("../studio-engine/labs/RectifierLab.jsx"),
  converter: () => import("../studio-engine/labs/ConverterLab.jsx"),
  idmt: () => import("../studio-engine/labs/IdmtLab.jsx"),
  lead: () => import("../studio-engine/labs/LeadLab.jsx"),
};

const PRIMARY_TABS = ["circuits", "control", "digital", "signals"];
const PRIMARY = PRIMARY_TABS.map((t) => STUDIO_WORKSPACES.find((w) => w.tab === t)).filter(Boolean);
const GROUPS = [
  { title: "Power electronics", tabs: ["dcdc", "rectifier", "inverter"] },
  { title: "Power systems and machines", tabs: ["power", "machine"] },
  { title: "Measurement and fields", tabs: ["bridge", "meter", "smith"] },
  { title: "Circuits and logic", tabs: ["circuit"] },
];
const BUILD_TAGS = {
  circuits: ["Place and wire", "Transient", "AC sweep"],
  control: ["Step response", "Bode", "Nyquist", "Routh"],
  digital: ["State diagram", "Truth table", "K-map"],
  signals: ["Convolution", "Fourier series", "s-plane", "Aliasing"],
};

const BUILD_ICON = { circuits: CircuitBoard, control: SlidersHorizontal, digital: Binary, signals: AudioWaveform };

/** Bold Big colour drawing for each Build studio, in the style of the Home studio tiles. */
function StudioArt({ tab }) {
  if (tab === "control") {
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const u = i / 80;
      const t = u * 22;
      const z = 0.35;
      const wd = Math.sqrt(1 - z * z);
      const y = 1 - (Math.exp(-z * t) / wd) * Math.sin(wd * t + Math.acos(z));
      pts.push(`${(16 + u * 288).toFixed(1)},${(118 - y * 70).toFixed(1)}`);
    }
    return (
      <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <line x1="16" y1="48" x2="320" y2="48" stroke="#ffffff" strokeWidth="4" strokeDasharray="3 12" opacity="0.55" />
        <polyline points={pts.join(" ")} fill="none" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (tab === "digital") {
    const nodes = [52, 124, 196, 268];
    return (
      <svg viewBox="0 0 320 180" aria-hidden="true">
        <line x1="52" y1="90" x2="268" y2="90" stroke="#ffffff" strokeWidth="8" />
        <path d="M268 62 C300 40 300 140 268 118" fill="none" stroke="#ffffff" strokeWidth="7" />
        {nodes.map((x, i) => (
          <circle key={x} cx={x} cy="90" r={i === 2 ? 30 : 21} fill={i === 2 ? "#ffe08a" : "#125a59"} stroke="#ffffff" strokeWidth="7" />
        ))}
      </svg>
    );
  }
  if (tab === "signals") {
    const pts = [];
    for (let i = 0; i <= 160; i++) {
      const u = i / 160;
      let y = 0;
      for (let k = 0; k < 4; k++) y += Math.sin((2 * k + 1) * 4 * Math.PI * u) / (2 * k + 1);
      pts.push(`${(u * 320).toFixed(1)},${(90 - (y * 4 / Math.PI) * 52).toFixed(1)}`);
    }
    return (
      <svg viewBox="0 0 320 180" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 36H80V144H160V36H240V144H320" fill="none" stroke="#1b2430" strokeWidth="5" opacity="0.4" />
        <polyline points={pts.join(" ")} fill="none" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 320 180" aria-hidden="true">
      <path d="M40 84V30H96l10-14 18 28 18-28 18 28 10-14H262V70 M262 124V156H40V110" fill="none" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="222" y="92" width="80" height="32" fill="#ffd77a" />
      <line x1="214" y1="70" x2="310" y2="70" stroke="#ffffff" strokeWidth="10" strokeLinecap="round" />
      <line x1="214" y1="124" x2="310" y2="124" stroke="#ffffff" strokeWidth="10" strokeLinecap="round" />
      <circle cx="40" cy="97" r="20" fill="#ffffff" />
    </svg>
  );
}

function BuildStudio({ studio, onOpen }) {
  return (
    <article className="rv-studio" data-subject={bcSubject(studio.tab)}>
      <button type="button" className="rv-studio-thumb" onClick={onOpen} tabIndex={-1} aria-hidden="true">
        <StudioArt tab={studio.tab} />
      </button>
      <div className="rv-studio-body">
        <h3>
          <span className="rv-studio-glyph" aria-hidden="true">
            {(() => {
              const Icon = BUILD_ICON[studio.tab] || CircuitBoard;
              return <Icon size={16} strokeWidth={1.75} />;
            })()}
          </span>
          {studio.title}
        </h3>
        <p>{studio.blurb}</p>
        <ul className="rv-tags" aria-label="What it does">
          {(BUILD_TAGS[studio.tab] || []).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <button type="button" className="rv-link rv-studio-open" onClick={onOpen} aria-label={`Open studio: ${studio.title}`}>
          Open studio <ArrowRight size={14} aria-hidden />
        </button>
      </div>
    </article>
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

  // The top bar shows the name; this says it to a screen reader. The small studios carry their own.
  const name = tab === "labs" ? LAB_TITLES[lab] : BENCH[tab] ? "" : STUDIO_WORKSPACES.find((w) => w.tab === (tab === "timing" ? "digital" : tab))?.title;

  return (
    <div className={`studio-page page-column${inWorkspace ? " studio-page-workspace" : " studio-home"}`}>
      {!inWorkspace ? (
        <PageHeader
          className="studio-home-header"
          title="Studios"
        />
      ) : name ? <h1 className="visually-hidden">{name}</h1> : null}

      {tab === "home" || tab === "diagrams" ? (
        <>
          <div className="bc-page-stage" data-subject="machines">
            <div className="bc-page-stage-in">
              <h2 className="bc-page-stage-title">Studios.</h2>
              <p className="bc-page-stage-lede">Build circuits, tune loops, design logic, and test power systems live on this machine.</p>
            </div>
          </div>
          <div className="bc-page-body rv-studios">
          <section aria-labelledby="studio-build-heading">
            <div className="rv-panel-head">
              <h2 id="studio-build-heading">Build</h2>
            </div>
            <div className="rv-studio-list">
              {PRIMARY.map((w) => (
                <BuildStudio key={w.id} studio={w} onOpen={() => openWorkspace(w.tab)} />
              ))}
            </div>
          </section>
          <section aria-labelledby="studio-study-heading">
            <div className="rv-panel-head">
              <h2 id="studio-study-heading">Study a topic</h2>
            </div>
            <div className="rv-group-grid">
              {GROUPS.map((g) => (
                <section key={g.title} className="rv-panel" data-subject={bcSubject(g.title)} aria-label={g.title}>
                  <h3 className="rv-group-title">{g.title}</h3>
                  <ul className="rv-rows is-tight">
                    {g.tabs
                      .map((t) => STUDIO_WORKSPACES.find((w) => w.tab === t))
                      .filter(Boolean)
                      .map((w) => (
                        <li key={w.id}>
                          <button type="button" className="rv-row" onClick={() => openWorkspace(w.tab)}>
                            <span className="rv-row-main">
                              <span className="rv-row-title">{w.title}</span>
                              <span className="rv-row-meta">{w.blurb}</span>
                            </span>
                            <ArrowRight size={14} aria-hidden className="rv-row-go" />
                          </button>
                        </li>
                      ))}
                  </ul>
                </section>
              ))}
            </div>
          </section>
          </div>
        </>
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

      {tab === "signals" ? (
        <div className="studio-workspace-pane studio-circuits">{renderSlot("signals.studio")}</div>
      ) : null}

      {/* Gate timing card retired: old `timing` links open Digital Studio in Logic & timing. */}
      {tab === "timing" ? (
        <div className="studio-workspace-pane">
          {renderSlot("digital.studio", { autoBoot: true, initialGolden: "hazard_static1", urlTab: "timing" })}
        </div>
      ) : null}

      {["machine", "power", "smith", "bridge", "circuit", "meter"].includes(tab) ? (
        <Bench key={tab} studio={tab} onNavigate={onNavigate} />
      ) : null}
    </div>
  );
}
