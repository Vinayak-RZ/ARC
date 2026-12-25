import { useCallback, useEffect, useState } from "react";

/** Module cache so remounts / first Learn open do not flash an empty workspace. */
let curriculumCache = null;
let curriculumInflight = null;
let achievementsCache = null;

function fetchCurriculum() {
  if (curriculumCache) return Promise.resolve(curriculumCache);
  if (curriculumInflight) return curriculumInflight;
  curriculumInflight = fetch("/api/learn/curriculum")
    .then((r) => {
      if (!r.ok) throw new Error("failed");
      return r.json();
    })
    .then((d) => {
      curriculumCache = d;
      return d;
    })
    .finally(() => {
      curriculumInflight = null;
    });
  return curriculumInflight;
}

/** Warm cache from AppShell idle so the first Learn click already has data. */
export function warmLearnData() {
  fetchCurriculum().catch(() => {});
  if (!achievementsCache) {
    fetch("/api/learn/achievements")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) achievementsCache = d;
      })
      .catch(() => {});
  }
}

export function useCurriculum() {
  const [data, setData] = useState(curriculumCache);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!curriculumCache);
  const reload = useCallback((bust = false) => {
    if (bust) {
      curriculumCache = null;
      curriculumInflight = null;
    }
    setLoading(!curriculumCache);
    fetchCurriculum()
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch(() => {
        setData(null);
        setError("failed");
      })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    reload(false);
  }, [reload]);
  return { data, error, loading, reload: () => reload(true) };
}

export function useAchievements() {
  const [data, setData] = useState(achievementsCache);
  const [error, setError] = useState("");
  const reload = useCallback(() => {
    // POST records the unlock dates, so each toast shows once; GET only reads.
    fetch("/api/learn/achievements", { method: "POST" })
      .then((r) => {
        if (!r.ok) throw new Error("failed");
        return r.json();
      })
      .then((d) => {
        achievementsCache = d;
        setData(d);
        setError("");
        if (d.newly_unlocked?.length) {
          const byId = Object.fromEntries((d.achievements || []).map((a) => [a.id, a.title || a.id]));
          const titles = d.newly_unlocked.map((id) => byId[id] || String(id).replace(/-/g, " "));
          window.dispatchEvent(new CustomEvent("arc:achievements", { detail: titles }));
        }
      })
      .catch(() => {
        setData(null);
        setError("failed");
      });
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, error, reload };
}

export function postProgress(body) {
  return fetch("/api/learn/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => {
    if (!r.ok) throw new Error("failed");
    return r.json();
  });
}

export function tryRecipe(recipeId) {
  return fetch(`/api/learn/recipes/${encodeURIComponent(recipeId)}/try`, {
    method: "POST",
  }).then((r) => {
    if (!r.ok) throw new Error("failed");
    return r.json();
  });
}
