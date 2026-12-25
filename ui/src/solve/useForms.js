import { useCallback, useEffect, useState } from "react";

let kept = null; // the forms do not change while Arc runs

/** The kinds of problem Arc can solve. `forms` is null until they arrive. */
export function useForms() {
  const [forms, setForms] = useState(kept);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(() => {
    if (kept) return;
    setFailed(false);
    fetch("/api/solvers")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setForms((kept = d.forms)))
      .catch(() => setFailed(true));
  }, []);
  useEffect(reload, [reload]);
  return { forms, failed, reload };
}
