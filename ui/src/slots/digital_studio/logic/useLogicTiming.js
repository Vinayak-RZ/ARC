import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { analysisStatus } from "./StatusChip.jsx";
import { describeHold, localIssue } from "./logicModel.js";
import { analyzeTiming, fixHazard } from "./timingApi.js";

const DEFAULT_STIM = { initial: {}, toggle: null, at_ns: 10 };

/**
 * Live, debounced timing analysis for the logic view. Results are cleared whenever
 * `resetKey` changes (preset switch) and never reported as Verified while stale.
 */
export function useLogicTiming({ logic, active, resetKey, commit }) {
  const [stim, setStim] = useState(DEFAULT_STIM);
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const seq = useRef(0);
  const store = useRef({}); // resetKey -> last good analysis, so returning to a section shows it at once
  const pendingFix = useRef(null);
  const autoStim = useRef(true); // until the user (or a hazard replay) picks a stimulus
  const [fixedHazard, setFixedHazard] = useState(null);

  const inputs = logic?.inputs || [];
  const effStim = useMemo(() => {
    const initial = {};
    for (const n of inputs) initial[n.id] = stim.initial[n.id] ?? 0;
    const toggle = inputs.some((n) => n.id === stim.toggle) ? stim.toggle : inputs[0]?.id;
    return { initial, toggle, at_ns: stim.at_ns };
  }, [inputs, stim]);
  const stimKey = JSON.stringify(effStim);
  const issue = useMemo(() => localIssue(logic), [logic]);

  useEffect(() => {
    seq.current += 1;
    pendingFix.current = null;
    const hit = store.current[resetKey];
    autoStim.current = !hit;
    setFixedHazard(null);
    setAnalysis(hit ? hit.analysis : null);
    setError("");
    setNotice("");
    setPending(false);
    setStim(hit ? hit.stim : DEFAULT_STIM);
  }, [resetKey]);

  useEffect(() => {
    if (!active || !logic) {
      seq.current += 1;
      setPending(false);
      return undefined;
    }
    if (issue) {
      seq.current += 1;
      setAnalysis(null);
      setError(issue);
      setPending(false);
      return undefined;
    }
    const hit = store.current[resetKey];
    if (hit && hit.logic === logic && hit.stimKey === stimKey) {
      seq.current += 1;
      setPending(false);
      return undefined;
    }
    setPending(true);
    const mine = (seq.current += 1);
    const timer = setTimeout(() => {
      analyzeTiming(logic, effStim)
        .then((d) => {
          if (mine !== seq.current) return;
          setAnalysis(d);
          setError("");
          store.current[resetKey] = { analysis: d, logic, stim: effStim, stimKey };
          const pf = pendingFix.current;
          if (pf) {
            pendingFix.current = null;
            const gone = !(d.glitches || []).some((g) => g.signal === pf.output);
            setNotice(
              gone ? `Glitch gone: ${describeHold(pf.hazard)}` : `A glitch is still visible on ${pf.output}.`,
            );
            if (gone) setFixedHazard(pf.hazard);
          } else if (autoStim.current) {
            // First look at an example with hazards: open on the first hazard so the glitch is visible.
            autoStim.current = false;
            const h = (d.hazards || [])[0];
            if (h) replayRef.current?.(h, true);
          }
        })
        .catch((e) => {
          if (mine !== seq.current) return;
          setAnalysis(null);
          setError(e.message || String(e));
        })
        .finally(() => {
          if (mine === seq.current) setPending(false);
        });
    }, 250);
    return () => clearTimeout(timer);
    // effStim is covered by stimKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, logic, stimKey, issue]);

  /** Point the stimulus at a hazard (its recorded starting row, changing input flipped). */
  const replayRef = useRef(null);
  const replayHazard = useCallback(
    (h) => {
      autoStim.current = false;
      setNotice("");
      setFixedHazard(null);
      const initial = { ...(h.initial || h.fixed || {}) };
      for (const n of inputs) if (initial[n.id] == null) initial[n.id] = n.id === h.changing ? 1 : 0;
      setStim({ initial, toggle: h.changing, at_ns: stim.at_ns });
    },
    [inputs, stim.at_ns],
  );

  replayRef.current = replayHazard;

  const addConsensus = useCallback(
    async (h) => {
      setNotice("");
      try {
        const d = await fixHazard(logic, h);
        pendingFix.current = { output: h.output, hazard: h };
        commit(() => d.logic, "fix_hazard");
      } catch (e) {
        setNotice(e.message || String(e));
      }
    },
    [logic, commit],
  );

  return {
    stim: effStim,
    setStim: (f) => {
      autoStim.current = false;
      setStim(f);
    },
    analysis,
    error,
    pending,
    notice,
    fixedHazard,
    status: analysisStatus({ pending, analysis }),
    replayHazard,
    addConsensus,
  };
}
