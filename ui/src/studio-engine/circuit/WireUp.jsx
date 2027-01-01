import { useState } from "react";

const ENDS = { source_v: ["+ end", "− end"], source_i: ["tail", "arrow end"], diode: ["arrow in", "arrow out"] };

/** Every place a wire can end: [port, name]. */
function ends(node) {
  const { kind, refdes } = node.data;
  if (kind === "junction") return [[`${node.id}.n`, `Dot ${node.id}`]];
  if (kind === "ground") return [[`${node.id}.n1`, refdes]];
  return (ENDS[kind] || ["end 1", "end 2"]).map((name, k) => [`${node.id}.n${k + 1}`, `${refdes}, ${name}`]);
}

/** Wiring without dragging: from an end of the chosen part to any other end. */
export function WireUp({ part, nodes, onConnect }) {
  const own = ends(part);
  const others = nodes.filter((n) => n.id !== part.id).flatMap(ends);
  const [from, setFrom] = useState(own[0][0]);
  const [to, setTo] = useState(others[0]?.[0] || "");
  if (!others.length) return null;
  const pick = (list, value) => (list.some(([port]) => port === value) ? value : list[0][0]);
  const [a, b] = [pick(own, from), pick(others, to)];
  const options = (list) => list.map(([port, name]) => <option key={port} value={port}>{name}</option>);
  return (
    <section className="cs-inspector-section">
      <h3>Wire it up</h3>
      <div className="cs-inspector-grid">
        <label htmlFor="cs-wire-from">From</label>
        <select id="cs-wire-from" value={a} onChange={(e) => setFrom(e.target.value)}>{options(own)}</select>
        <label htmlFor="cs-wire-to">To</label>
        <select id="cs-wire-to" value={b} onChange={(e) => setTo(e.target.value)}>{options(others)}</select>
        <span />
        <button type="button" className="cs-btn-tool" onClick={() => {
          const [[source, sourceHandle], [target, targetHandle]] = [a.split("."), b.split(".")];
          onConnect({ source, sourceHandle, target, targetHandle });
        }}>Add the wire</button>
      </div>
    </section>
  );
}
