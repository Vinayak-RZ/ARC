import { useEffect, useRef, useState } from "react";
import { analysisStatus } from "../logic/StatusChip.jsx";
import { analyzeSeq } from "./seqApi.js";
import { cyclesFor } from "./seqModel.js";

/**
 * Live analysis of the sequential-timing model. Debounced ~150 ms; a response that is no longer the
 * newest request is ignored. The last good answer per section session is kept so switching back is
 * instant, and a stale answer is dimmed (never reported Verified) until the new one lands.
 */
export function useSeqAnalysis({ seq, active, resetKey }) {
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const token = useRef(0);
  const store = useRef({});
  const key = JSON.stringify(seq);

  useEffect(() => {
    token.current += 1;
    const hit = store.current[resetKey];
    setAnalysis(hit ? hit.analysis : null);
    setError("");
    setPending(false);
  }, [resetKey]);

  useEffect(() => {
    if (!active || !seq) {
      token.current += 1;
      setPending(false);
      return undefined;
    }
    const hit = store.current[resetKey];
    if (hit && hit.key === key) {
      token.current += 1;
      setPending(false);
      return undefined;
    }
    setPending(true);
    const mine = (token.current += 1);
    const timer = setTimeout(() => {
      analyzeSeq(seq, cyclesFor(seq))
        .then((d) => {
          if (mine !== token.current) return;
          store.current[resetKey] = { analysis: d, key };
          setAnalysis(d);
          setError("");
        })
        .catch((e) => {
          if (mine !== token.current) return;
          setError(e.message || String(e));
        })
        .finally(() => {
          if (mine === token.current) setPending(false);
        });
    }, 150);
    return () => clearTimeout(timer);
    // seq is covered by key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key, resetKey]);

  const stale = pending && !!analysis;
  return {
    analysis,
    error,
    pending,
    stale,
    status: error ? "Unchecked" : analysisStatus({ pending, analysis }),
  };
}
