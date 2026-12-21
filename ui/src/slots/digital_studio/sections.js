// One remembered session per section so switching sections keeps each section's edits.

const STORE = "arc.digital.sections";
export const SECTION_KEYS = ["fsm:moore", "fsm:mealy", "logic", "seq"];

export function sectionKeyOf(diagram) {
  if (diagram?.meta?.active_view === "logic") return "logic";
  if (diagram?.meta?.active_view === "seq") return "seq";
  return diagram?.meta?.machine_type === "mealy" ? "fsm:mealy" : "fsm:moore";
}

export function viewOf(key) {
  return key === "logic" ? "logic" : key === "seq" ? "seq" : "fsm";
}

export function readRemembered() {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) || "{}") || {};
  } catch {
    return {};
  }
}

export function remember(key, sessionId) {
  try {
    sessionStorage.setItem(STORE, JSON.stringify({ ...readRemembered(), [key]: sessionId }));
  } catch {
    /* storage unavailable: sections simply start fresh next time */
  }
}

export function forget(key) {
  try {
    const m = readRemembered();
    delete m[key];
    sessionStorage.setItem(STORE, JSON.stringify(m));
  } catch {
    /* ignore */
  }
}

const json = (r) => r.json();

export const sessionApi = {
  get: (sid) =>
    fetch(`/api/digital-studio/sessions/${sid}`)
      .then(json)
      .then((p) => {
        if (p.error) throw new Error(p.error);
        return p;
      }),
  create: (golden, title) =>
    fetch("/api/digital-studio/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title || "Digital Studio", golden }),
    })
      .then(json)
      .then((p) => {
        if (p.error) throw new Error(p.error);
        return p;
      }),
};

/** Everything the studio shows for one section, so it can be swapped in as one step. */
export function snapshotOf(p, golden) {
  return {
    session: p,
    simResult: p.last_sim || null,
    inputString: p.diagram?.meta?.sim_example || "",
    goldenId: golden || p.diagram?.meta?.golden_id || "",
  };
}
