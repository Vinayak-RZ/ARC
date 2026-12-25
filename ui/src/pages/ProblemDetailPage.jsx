import { useCallback, useEffect, useRef, useState } from "react";
import { useResizable } from "../shell/useResizable.js";
import { Splitter } from "../shell/Splitter.jsx";
import { useLayout } from "../store.js";
import { renderSlot } from "../slots/registry.js";
import { EngineArtifacts } from "../slots/engine/EngineArtifacts.jsx";
import { hasDrawing, hasFigures } from "../slots/engine/tabs.js";
import { StepTimeline, TraceDiagnostics } from "../components/StepTimeline.jsx";
import { ParametersPanel } from "../components/ParametersPanel.jsx";
import { ProblemHeader } from "../components/ProblemHeader.jsx";
import { LabVerifyPanel } from "../components/LabVerifyPanel.jsx";
import { LabActivityPanel } from "../components/LabActivityPanel.jsx";

const TABS = [
  { id: "work", label: "Work" },
  { id: "figures", label: "Figures", when: hasFigures },
  { id: "diagram", label: "Diagram", when: hasDrawing },
  { id: "activity", label: "Activity" },
];

export function ProblemDetailPage({ id, data: initialData, runMeta, onNavigate, onRunsChange }) {
  const [data, setData] = useState(initialData);
  const [busy, setBusy] = useState(false);
  const [runError, setRunError] = useState("");
  const shown = useRef(id);
  useEffect(() => {
    shown.current = id;
    setRunError("");
  }, [id]);
  useEffect(() => {
    setData(initialData);
  }, [initialData, id]);

  const refreshRun = useCallback(async () => {
    if (!id) return;
    try {
      const r = await fetch(`/api/runs/${id}`);
      const next = r.ok ? await r.json() : null;
      if (next && shown.current === id) setData(next);
    } catch {
      /* keep prior */
    }
  }, [id]);

  const labPost = useCallback(
    async (path) => {
      if (!id) return;
      await fetch(`/api/runs/${id}/lab/${path}`, { method: "POST" });
      await refreshRun();
    },
    [id, refreshRun],
  );

  const tabs = TABS.filter((t) => !t.when || t.when(data));
  const chosen = useLayout((s) => s.problemTab);
  const tab = tabs.some((t) => t.id === chosen) ? chosen : "work";
  const setTab = useLayout((s) => s.setProblemTab);
  const drawer = useLayout((s) => s.parametersOpen);
  const bodyRef = useRef(null);
  const drawerSplit = useResizable({
    key: "problem.parameters", cssVar: "--pd-drawer-w", axis: "x", defaultPx: 300, minPx: 240, maxPx: 560,
    side: "end", containerRef: bodyRef, minOtherPx: 360, enabled: Boolean(drawer),
  });
  const setStale = useLayout((s) => s.setParametersStale);
  const runAgain = useCallback(
    async (changes = {}) => {
      setBusy(true);
      setRunError("");
      try {
        const r = await fetch(`/api/runs/${id}/run-again`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changes }) });
        const body = await r.json().catch(() => ({}));
        if (!r.ok || !body.run_id) throw new Error(body.error || "The run failed. Try again.");
        onRunsChange?.();
        if (shown.current !== id) return;
        setStale(false);
        const open = useLayout.getState().parametersOpen;
        onNavigate?.({ view: "problems", runId: body.run_id });
        // Opening another problem closes the drawer. Here the next value is usually wanted straight away.
        useLayout.getState().setParametersOpen(open);
      } catch (err) {
        setRunError(err instanceof TypeError ? "Arc is not answering. Check that it is still running." : err.message);
      } finally {
        setBusy(false);
      }
    },
    [id, onNavigate, onRunsChange, setStale],
  );
  let recipeId = "";
  try {
    const evid = JSON.parse(data?.summary || "{}");
    recipeId = evid.recipe_id || "";
  } catch {
    recipeId = "";
  }

  return (
    <div className="page-column problem-detail">
      <ProblemHeader
        runMeta={runMeta}
        data={data}
        onNavigate={onNavigate}
        onRunAgain={data?.rerun?.recipe_id ? () => runAgain() : null}
        busy={busy}
      />
      {runError ? <p className="form-error" role="alert">{runError}</p> : null}
      {renderSlot("run.result", { id, runMeta })}
      <LabVerifyPanel
        runId={id}
        runData={data}
        labVerify={data?.lab_verify}
        labMeta={data?.lab}
        onAskAgent={() => labPost("re-derive")}
        onReRun={() => labPost("verify")}
        onAcceptSimulated={() => labPost("accept-simulated")}
      />
      <div className="problem-tabs tabs-underline" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className="tab-underline"
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div ref={bodyRef} className={`problem-detail-body${drawer ? " is-drawer-open" : ""}`}>
        <div className="problem-tab-panel">
          {tab === "work" ? <StepTimeline data={data} /> : null}
          {tab === "figures" ? <EngineArtifacts key={id} id={id} recipeId={recipeId} data={data} /> : null}
          {tab === "diagram" ? (
            <div className="diagram-shell">
              {renderSlot("run.canvas", { id, data })}
            </div>
          ) : null}
          {tab === "activity" ? (
            <>
              <LabActivityPanel labMeta={data?.lab} />
              {renderSlot("run.more", { id })}
              <TraceDiagnostics trace={data?.trace_excerpt} />
            </>
          ) : null}
        </div>
        {drawer ? (
          <aside className="parameters-drawer" aria-label="Parameters">
            <h2>Parameters</h2>
            <ParametersPanel
              problem={data?.problem}
              rerun={data?.rerun}
              busy={busy}
              onChange={setStale}
              onRun={runAgain}
              onOpenCircuit={() => onNavigate?.({ view: "studio", tab: "circuits", run: id })}
            />
          </aside>
        ) : null}
        <Splitter
          resizable={drawerSplit}
          label="Resize parameters drawer"
          media="(min-width: 701px)"
          frameStyle={{ position: "absolute", top: 0, bottom: 0, right: 0, width: "var(--pd-drawer-w, 300px)" }}
        />
      </div>
    </div>
  );
}
