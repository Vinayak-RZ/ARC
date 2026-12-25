/**
 * The desktop shell sets `window.__ARC_DESKTOP__` before the page loads (desktop/src-tauri/src/main.rs).
 * In a plain browser it is absent, so Workspaces has no navigation entry and its routes do not exist.
 */
const shell = typeof window === "undefined" ? null : window.__ARC_DESKTOP__;

export const isDesktop = Boolean(shell?.token);

async function request(path, options = {}) {
  const res = await fetch(`/api/workspaces${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", "X-Arc-Desktop": shell?.token || "" },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Arc could not finish that. Try again.");
  }
  return res;
}

const json = (path, options) => request(path, options).then((r) => r.json());
const post = (path, body) => json(path, { method: "POST", body: JSON.stringify(body) });
const file = (id, path) => `/${id}/file?path=${encodeURIComponent(path)}`;

export const workspaces = {
  recent: () => json("").then((d) => d.workspaces),
  bind: (path) => post("", { path }).then((d) => d.workspace),
  forget: (id) => json(`/${id}`, { method: "DELETE" }),
  files: (id, since = "") => json(`/${id}/files?since=${since}`),
  bytes: (id, path) => request(file(id, path)).then((r) => r.arrayBuffer()),
  text: (id, path) => request(file(id, path)).then((r) => r.text()),
  sidecar: (id, path) => json(`/${id}/sidecar?path=${encodeURIComponent(path)}`),
  targets: () => json("/targets").then((d) => d.targets),
  suggest: (text) => post("/suggest", { text }),
  send: (id, body) => post(`/${id}/send`, body).then((d) => d.entry),
};

/** The native folder picker. Resolves to a path, or null when the student cancels. */
export function pickFolder() {
  return window.__TAURI__.core.invoke("pick_folder");
}
