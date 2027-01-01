import { Suspense, lazy, useEffect, useState } from "react";
import { ArrowRight, AudioWaveform, Binary, CircuitBoard, SlidersHorizontal } from "lucide-react";
import { useLayout } from "../store.js";
import { PageHeader } from "../components/PageHeader.jsx";
import { renderSlot } from "../slots/registry.js";
import { CircuitSandbox } from "../studio-engine/CircuitSandbox.jsx";
import { DCDC_PRESETS, INV_PRESETS, RECT_PRESETS, BUCK, RECT_FULL, INVERTER_H } from "../studio-engine/powerGraphs.js";
import { LinesStudio } from "../studio-engine/lines/LinesStudio.jsx";
import { Bench } from "../studio-engine/bench/Bench.jsx";
import { Measure } from "../studio-engine/measure/Measure.jsx";
import { ConverterPlay, START as CONVERTER_START } from "../studio-engine/converter/ConverterPlay.jsx";
import { RectifyPlay, START as RECTIFY_START } from "../studio-engine/rectify/RectifyPlay.jsx";
import { InvertPlay, START as INVERT_START } from "../studio-engine/invert/InvertPlay.jsx";
import { BENCH } from "../studio-engine/bench/fields.js";
import { STUDIO_WORKSPACES } from "../studio-engine/catalog.js";
import { LAB_REGISTRY } from "../studio-engine/labs/registry.js";
import { bcSubject } from "../bcSubject.js";
import { StudioStage } from "../components/StudioStage.jsx";
import { StudiosShelf } from "./StudiosShelf.jsx";

const MachinesPage = lazy(() => import("../studio-engine/machines/MachinesPage.jsx"));

const LAB_LOADERS = {
  rectifier: () => import("../studio-engine/labs/RectifierLab.jsx"),
  converter: () => import("../studio-engine/labs/ConverterLab.jsx"),
  idmt: () => import("../studio-engine/labs/IdmtLab.jsx"),
  lead: () => import("../studio-engine/labs/LeadLab.jsx"),
};

const LAB_SUBJECTS = { rectifier: "pe", converter: "pe", idmt: "power", lead: "control" };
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

/** A view chip: a converter opens as something to play with; the schematic and solver stay under Circuit. */
function usePlayOrCircuit() {
  const [mode, setMode] = useState(() => (new URLSearchParams(window.location.search).get("pm") === "circuit" ? "circuit" : "play"));
  const pick = (next) => {
    setMode(next);
    const url = new URL(window.location.href);
    if (next === "circuit") url.searchParams.set("pm", next);
    else url.searchParams.delete("pm");
    window.history.replaceState(window.history.state, "", url);
  };
  const modes = (
    <div className="cp-chips" role="group" aria-label="View">
      {[["play", "Play"], ["circuit", "Circuit"]].map(([id, name]) => <button key={id} type="button" className={mode === id ? "chip is-pressed" : "chip"} aria-pressed={mode === id} onClick={() => pick(id)}>{name}</button>)}
    </div>
  );
  return [mode, modes];
}

function DcdcStudio({ title }) {
  const [mode, modes] = usePlayOrCircuit();
  const [topology, setTopology] = useState("buck");
  const [values, setValues] = useState(CONVERTER_START);
  return (
    <div className="studio-workspace-pane studio-circuits st-column">
      {mode === "play" ? <ConverterPlay topology={topology} onTopology={setTopology} values={values} setValues={setValues} modes={modes} /> : (
        <CircuitSandbox initialGraph={BUCK} presets={DCDC_PRESETS} storageKey="arc-dcdc-graph-v4" studyKind="dcdc" title={title} stageExtra={modes} />
      )}
    </div>
  );
}

function RectifierStudio({ title }) {
  const [mode, modes] = usePlayOrCircuit();
  const [values, setValues] = useState(RECTIFY_START);
  return (
    <div className="studio-workspace-pane studio-circuits st-column">
      {mode === "play" ? <RectifyPlay values={values} setValues={setValues} modes={modes} /> : (
        <CircuitSandbox initialGraph={RECT_FULL} presets={RECT_PRESETS} storageKey="arc-rect-graph-v4" studyKind="rectifier" title={title} stageExtra={modes} />
      )}
    </div>
  );
}

function InverterStudio({ title }) {
  const [mode, modes] = usePlayOrCircuit();
  const [values, setValues] = useState(INVERT_START);
  return (
    <div className="studio-workspace-pane studio-circuits st-column">
      {mode === "play" ? <InvertPlay values={values} setValues={setValues} modes={modes} /> : (
        <CircuitSandbox initialGraph={INVERTER_H} presets={INV_PRESETS} storageKey="arc-inv-graph-v4" studyKind="inverter" title={title} stageExtra={modes} />
      )}
    </div>
  );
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

  // The subject sets the colour of the stage and of everything drawn below it.
  const subject = !inWorkspace ? undefined
    : tab === "labs" ? LAB_SUBJECTS[lab] || "circuits"
      : ["dcdc", "rectifier", "inverter"].includes(tab) ? "pe"
        : tab === "timing" ? "electronics" : bcSubject(tab);

  return (
    <div className={`studio-page page-column${inWorkspace ? " studio-page-workspace" : " studio-home"}`} data-subject={subject}>
      {!inWorkspace ? <h1 className="visually-hidden">Studios</h1> : null}

      {tab === "home" || tab === "diagrams" ? (
        <StudiosShelf onOpen={(workspaceTab) => openWorkspace(workspaceTab)} />
      ) : null}

      {tab === "control" ? (
        <div className="studio-workspace-pane">{renderSlot("control.studio", { autoBoot: true })}</div>
      ) : null}

      {tab === "digital" ? (
        <div className="studio-workspace-pane st-column">
          <StudioStage subject="electronics" title="Digital Studio" />
          {renderSlot("digital.studio", { autoBoot: true })}
        </div>
      ) : null}

      {tab === "circuits" ? (
        <div className="studio-workspace-pane studio-circuits st-column">
          <StudioStage subject="circuits" title="Circuit Studio" />
          <CircuitSandbox linkedRunId={studioRunId} />
        </div>
      ) : null}

      {tab === "labs" ? (
        <div className="studio-workspace-pane studio-labs">{lab ? <LabPane labId={lab} /> : <p className="hint">Unknown lab.</p>}</div>
      ) : null}

      {tab === "dcdc" ? <DcdcStudio title={STUDIO_WORKSPACES.find((w) => w.tab === "dcdc")?.title} /> : null}

      {tab === "rectifier" ? <RectifierStudio title={STUDIO_WORKSPACES.find((w) => w.tab === "rectifier")?.title} /> : null}

      {tab === "inverter" ? <InverterStudio title={STUDIO_WORKSPACES.find((w) => w.tab === "inverter")?.title} /> : null}

      {tab === "signals" ? (
        <div className="studio-workspace-pane studio-circuits">{renderSlot("signals.studio")}</div>
      ) : null}

      {/* Gate timing card retired: old `timing` links open Digital Studio in Logic & timing. */}
      {tab === "timing" ? (
        <div className="studio-workspace-pane st-column">
          <StudioStage subject="electronics" title="Digital Studio" />
          {renderSlot("digital.studio", { autoBoot: true, initialGolden: "hazard_static1", urlTab: "timing" })}
        </div>
      ) : null}

      {tab === "bridge" || tab === "meter" ? (
        <div className="studio-workspace-pane">
          <Measure key={tab} tab={tab} onNavigate={onNavigate} />
        </div>
      ) : null}

      {tab === "machine" ? <Suspense fallback={<StudioStage subject="machines" title="Machines" />}><MachinesPage onNavigate={onNavigate} /></Suspense> : null}

      {tab === "smith" ? <LinesStudio onNavigate={onNavigate} /> : null}

      {["power", "circuit"].includes(tab) ? (
        <Bench key={tab} studio={tab} onNavigate={onNavigate} />
      ) : null}
    </div>
  );
}
