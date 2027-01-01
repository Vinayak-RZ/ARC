/** A circuit that travels inside its own link: `…?view=studio&tab=circuits#c=<code>`.
 *  Everything after # stays in the browser, so a shared link needs no server and no account.
 *  The code comes from a stranger, so decoding rebuilds the graph field by field. */
import { MAX_EDGES, MAX_NODES, PARTS, SCHEMA } from "../../slots/canvas/graph.js";

const TYPES = new Set([...PARTS.map((p) => p.type), "junction"]);
const ID = /^[A-Za-z0-9_-]{1,24}$/;
const PIN = /^[A-Za-z0-9_-]{1,24}\.[A-Za-z0-9_+-]{1,12}$/;
const MAX_CODE = 12000;

const toBase64Url = (text) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromBase64Url = (code) =>
  new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

export function encodeCircuit(graph, title = "", labels = {}) {
  return toBase64Url(
    JSON.stringify([
      1,
      String(title).slice(0, 80),
      graph.nodes.map((n) => {
        const row = [n.id, n.type, n.refdes, n.value ?? null, n.unit || "", Math.round(n.x), Math.round(n.y), n.rot || 0];
        const label = labels[n.id]?.label;
        return label ? [...row, String(label).slice(0, 40)] : row;
      }),
      graph.edges.map((e) => [e.from, e.to]),
    ]),
  );
}

/** `{ graph, title, labels }`, or null when the code is not a circuit Arc made. */
export function decodeCircuit(code) {
  try {
    if (!code || code.length > MAX_CODE) return null;
    const [version, title, rows, wires] = JSON.parse(fromBase64Url(code));
    if (version !== 1 || !rows.length || rows.length > MAX_NODES * 2 || wires.length > MAX_EDGES * 2) return null;
    const ids = new Set();
    const labels = {};
    const nodes = rows.map(([id, type, refdes, value, unit, x, y, rot, label]) => {
      if (!ID.test(id) || ids.has(id) || !TYPES.has(type)) throw new Error("part");
      if (value !== null && !Number.isFinite(value)) throw new Error("value");
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("place");
      ids.add(id);
      if (label) labels[id] = { label: String(label).slice(0, 40) };
      return {
        id, type, refdes: String(refdes).slice(0, 24), value, unit: String(unit).slice(0, 8),
        x, y, rot: [90, 180, 270].includes(rot) ? rot : 0,
      };
    });
    const edges = wires.map(([from, to], i) => {
      for (const pin of [from, to]) if (!PIN.test(pin) || !ids.has(pin.split(".")[0])) throw new Error("wire");
      return { id: `e${i + 1}`, from, to };
    });
    return { graph: { schema: SCHEMA, nodes, edges }, title: String(title).slice(0, 80), labels };
  } catch {
    return null;
  }
}

export const codeInHash = (hash) => /^#c=([A-Za-z0-9_-]+)$/.exec(hash || "")?.[1] || "";

/** The link for the circuit on screen. The desktop app and a local server are not reachable by a
 *  friend, so a build that knows its public address (VITE_PUBLIC_URL) points there instead. */
export function shareLink(code, here, publicUrl = "") {
  const from = new URL(here);
  const url = new URL(publicUrl || from.origin + from.pathname);
  url.searchParams.set("view", "studio");
  for (const key of ["tab", "pm"]) {
    const kept = from.searchParams.get(key);
    if (kept) url.searchParams.set(key, kept);
  }
  url.hash = `c=${code}`;
  return url.toString();
}
