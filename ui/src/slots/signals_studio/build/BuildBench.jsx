import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Background, Controls, Handle, Position, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { BLOCKS, EXPERIMENTS, GAMES, RATE, match, run, startsOf } from "./model.js";
import { SPEED } from "./sound.js";
import { Listen, Stage, nice, path } from "./Stage.jsx";
import "./build.css";

const GROUPS = ["Sources", "Combine", "Change"];
const KEY = "arc.signals.bench";
const MAX_BLOCKS = 16;

const peakOf = (y) => y.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const ports = (n) => Array.from({ length: n }, (_, i) => `${((i + 1) / (n + 1)) * 100}%`);

const BlockNode = memo(function BlockNode({ data, selected }) {
  const spec = BLOCKS[data.type];
  const first = spec.params[0];
  return (
    <div className={`sb-block${selected ? " is-selected" : ""}${data.looped ? " is-looped" : ""}`}>
      {ports(spec.inputs).map((top, i) => <Handle key={i} id={`in${i}`} type="target" position={Position.Left} style={{ top }} />)}
      <span className="sb-block-name">{spec.name}{first ? <i>{data.params[first[0]]} {first[6]}</i> : null}</span>
      <svg viewBox="0 0 150 54" aria-hidden><path className="sb-zero" d="M0 27H150" /><path className="sb-trace" d={path(data.y, data.from, data.span, 150, 54, data.top)} /></svg>
      <Handle type="source" position={Position.Right} />
    </div>
  );
});
const NODE_TYPES = { block: BlockNode };

function stored() {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY));
    // A save from an older version, or a damaged one: fill what is missing, and drop it if it cannot be used.
    if (kept?.blocks?.every((b) => BLOCKS[b.type] && Number.isFinite(b.x) && Number.isFinite(b.y)) && Array.isArray(kept.wires)) {
      return { ...kept, span: kept.span || 1, blocks: kept.blocks.map((b) => ({ ...b, params: { ...startsOf(b.type), ...b.params } })) };
    }
  } catch {
    // nothing kept, or it cannot be read
  }
  return null;
}
// A game's bench is copied without its target, which is a function.
const fresh = (id) => ({ id, ...structuredClone(EXPERIMENTS[id]) });
const freshGame = (id) => { const { blocks, wires, probe, span } = GAMES[id]; return structuredClone({ blocks, wires, probe, span }); };
const toNodes = (blocks, probe) => blocks.map((b) => ({ id: b.id, type: "block", position: { x: b.x, y: b.y }, selected: b.id === probe, data: {} }));

/** Seconds into the repeating signal while running. */
function useClock(running) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
    let last = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      const step = (now - last) / 1000;
      if (step > 0.03) { last = now; setAt((t) => (t + step * 0.15) % 1); }
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [running]);
  return at;
}

function Bench({ running }) {
  const [start] = useState(() => stored() || fresh("noisy"));
  const [experiment, setExperiment] = useState(start.id);
  const [blocks, setBlocks] = useState(start.blocks);
  const [wires, setWires] = useState(start.wires);
  const [probe, setProbe] = useState(start.probe);
  const [span, setSpan] = useState(start.span);
  const [game, setGame] = useState(GAMES[start.game] ? start.game : "");
  const [won, setWon] = useState({});
  const [nodes, setNodes, onNodesChange] = useNodesState(toNodes(start.blocks, start.probe));
  const flow = useReactFlow();
  const count = useRef(0);
  const from = Math.round(useClock(running) * RATE) % RATE;

  const { out, looped } = useMemo(() => run(blocks, wires), [blocks, wires]);

  useEffect(() => {
    const placed = blocks.map((b) => { const n = nodes.find((m) => m.id === b.id); return n ? { ...b, x: n.position.x, y: n.position.y } : b; });
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ id: experiment, blocks: placed, wires, probe, span, game }));
    } catch {
      // private mode: the bench just isn't remembered
    }
  }, [experiment, blocks, wires, probe, span, game, nodes]);

  // Undo: the bench as it was before each change. Turns of one slider count as one change.
  const past = useRef([]);
  const last = useRef({ key: "", at: 0 });
  const [undos, setUndos] = useState(0);
  const remember = (key = "") => {
    const now = Date.now();
    const same = key && key === last.current.key && now - last.current.at < 800;
    last.current = { key, at: now };
    if (same) return;
    const at = (b) => nodes.find((n) => n.id === b.id)?.position || b;
    past.current = [...past.current.slice(-49), { experiment, wires, probe, span, game, blocks: blocks.map((b) => ({ ...b, x: at(b).x, y: at(b).y })) }];
    setUndos(past.current.length);
  };
  const undo = () => {
    const was = past.current.pop();
    if (!was) return;
    last.current = { key: "", at: 0 };
    setUndos(past.current.length);
    setExperiment(was.experiment); setBlocks(was.blocks); setWires(was.wires); setProbe(was.probe); setSpan(was.span); setGame(was.game); setNodes(toNodes(was.blocks, was.probe));
  };
  const keys = useRef(null);
  keys.current = (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); }
  };
  useEffect(() => {
    const on = (e) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const open = (e) => {
    setBlocks(e.blocks); setWires(e.wires); setProbe(e.probe); setSpan(e.span); setNodes(toNodes(e.blocks, e.probe));
    requestAnimationFrame(() => flow.fitView({ padding: 0.15, maxZoom: 1.2 }));
  };
  const load = (id) => { remember(); setExperiment(id); setGame(""); open(fresh(id)); };
  // The stage grows and shrinks with a game, so the blocks are fitted again once it has.
  useEffect(() => { const t = setTimeout(() => flow.fitView({ padding: 0.12, maxZoom: 1.2 }), 80); return () => clearTimeout(t); }, [game]);
  const play = (id) => { remember(); setGame(id); setWon((w) => ({ ...w, [id]: false })); open(freshGame(id)); };

  /** A new block lands to the right of the chosen one, wired to it when it has an input. */
  const add = (type) => {
    if (blocks.length >= MAX_BLOCKS) return;
    remember();
    let id;
    do { count.current += 1; id = `b${count.current}`; } while (blocks.some((b) => b.id === id));
    const near = nodes.find((n) => n.id === probe);
    const wired = BLOCKS[type].inputs > 0 && near;
    const spot = wired ? { x: near.position.x + 220, y: near.position.y } : { x: near ? near.position.x - 40 : 0, y: Math.max(0, ...nodes.map((n) => n.position.y)) + 130 };
    while (nodes.some((n) => Math.abs(n.position.x - spot.x) < 150 && Math.abs(n.position.y - spot.y) < 100)) spot.y += 120;
    setBlocks((all) => [...all, { id, type, params: startsOf(type), ...spot }]);
    if (wired) setWires((all) => [...all, { source: near.id, target: id, input: 0 }]);
    setNodes((all) => [...all.map((n) => ({ ...n, selected: false })), { id, type: "block", position: spot, selected: true, data: {} }]);
    setProbe(id);
    requestAnimationFrame(() => flow.fitView({ padding: 0.15, maxZoom: 1.2, duration: 200 }));
  };

  const remove = (ids) => {
    remember("remove");
    setBlocks((all) => all.filter((b) => !ids.includes(b.id)));
    setWires((all) => all.filter((w) => !ids.includes(w.source) && !ids.includes(w.target)));
    setNodes((all) => all.filter((n) => !ids.includes(n.id)));
  };

  const chosen = blocks.find((b) => b.id === probe) || blocks[blocks.length - 1];
  const change = (key, v) => {
    remember(`${chosen.id}.${key}`);
    setBlocks((all) => all.map((b) => (b.id === chosen.id ? { ...b, params: { ...b.params, [key]: v } } : b)));
  };

  // A game judges its own output, whichever block is being looked at.
  const playing = GAMES[game];
  const target = useMemo(() => playing?.target() || null, [playing]);
  const judged = playing && (out.get(playing.probe) || null);
  const result = useMemo(() => (judged ? match(judged, target) : null), [judged, target]);
  const score = result ? Math.round(result.score * 100) : 0;
  useEffect(() => {
    if (result && result.score >= playing.need && !won[game]) setWon((w) => ({ ...w, [game]: true }));
  }, [result]);

  // In a game the stage and the sound stay on the output being matched, whichever block is being changed.
  const shownOut = (playing && blocks.find((b) => b.id === playing.probe)) || chosen;

  const shown = nodes.map((n) => {
    const b = blocks.find((m) => m.id === n.id);
    return b ? { ...n, ariaLabel: `${BLOCKS[b.type].name} block`, data: { type: b.type, params: b.params, y: out.get(b.id), from, span, top: Math.max(1, peakOf(out.get(b.id))), looped: looped.has(b.id) } } : n;
  });
  const edges = wires.map((w) => ({ id: `${w.source}-${w.target}-${w.input}`, source: w.source, target: w.target, targetHandle: `in${w.input}`, type: "smoothstep" }));

  return (
    <div className="sb-page" data-testid="signals-bench">
      <div className="sb-stage" data-subject="signals">
        <div className="sb-games" role="group" aria-label="Games">
          <span>Try a game:</span>
          {Object.entries(GAMES).map(([id, g]) => <button key={id} type="button" className={game === id ? "is-on" : undefined} aria-pressed={game === id} onClick={() => (game === id ? setGame("") : play(id))}>{won[id] ? "★ " : ""}{g.name}</button>)}
          {shownOut ? <Listen y={out.get(shownOut.id)} /> : null}
          <small>Sound plays {SPEED} times faster than the graph, so you can hear it.</small>
        </div>
        {playing ? (
          <div className={`sb-goal${won[game] ? " is-won" : ""}`} role="status">
            <p>{won[game] ? `★ Done. The output matches the dashed wave.` : playing.goal}</p>
            <b>{score}%</b>
            <span>match{won[game] ? "" : `, needs ${Math.round(playing.need * 100)}%`}</span>
            <div className="sb-bar-match" role="progressbar" aria-label="Match" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}><i style={{ width: `${score}%` }} /></div>
          </div>
        ) : null}
        {shownOut ? <Stage y={out.get(shownOut.id)} from={from} span={span} name={shownOut === chosen ? BLOCKS[chosen.type].name : "Output"} target={shownOut.id === playing?.probe ? target : null} shift={result?.shift || 0} /> : null}
      </div>
    <div className="sb">
      <nav className="sb-palette" aria-label="Blocks">
        {GROUPS.map((g) => (
          <div key={g} role="group" aria-label={g}>
            <h2>{g}</h2>
            {Object.entries(BLOCKS).filter(([, b]) => b.group === g).map(([type, b]) => <button key={type} type="button" disabled={blocks.length >= MAX_BLOCKS} onClick={() => add(type)}>{b.name}</button>)}
          </div>
        ))}
      </nav>
      <section className="sb-middle" aria-label="Bench">
        <div className="sb-bar">
          <label>Start from
            <select value={game ? "" : experiment} onChange={(e) => load(e.target.value)}>
              {game ? <option value="" disabled>The game above</option> : null}
              {Object.entries(EXPERIMENTS).map(([id, e]) => <option key={id} value={id}>{e.name}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => (game ? play(game) : load(experiment))}>Reset</button>
          <button type="button" disabled={!undos} onClick={undo}>Undo</button>
          <p>{looped.size ? "The wires make a loop, so those blocks have no output. Remove one wire." : playing ? "" : EXPERIMENTS[experiment]?.try}</p>
        </div>
        <div className="sb-canvas">
          <ReactFlow
            nodes={shown}
            edges={edges}
            nodeTypes={NODE_TYPES}
            onNodesChange={onNodesChange}
            onNodeClick={(_, n) => setProbe(n.id)}
            onSelectionChange={({ nodes: picked }) => picked.length === 1 && setProbe(picked[0].id)}
            onConnect={(c) => {
              remember();
              const input = Number(c.targetHandle?.slice(2) || 0);
              setWires((all) => [...all.filter((w) => !(w.target === c.target && w.input === input)), { source: c.source, target: c.target, input }]);
            }}
            onEdgesDelete={(gone) => {
              remember("remove");
              setWires((all) => all.filter((w) => !gone.some((e) => e.id === `${w.source}-${w.target}-${w.input}`)));
            }}
            onEdgesChange={() => {}}
            onNodesDelete={(gone) => remove(gone.map((n) => n.id))}
            deleteKeyCode={["Backspace", "Delete"]}
            fitView
            fitViewOptions={{ padding: 0.15, maxZoom: 1.2 }}
            minZoom={0.3}
          >
            <Background gap={16} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
        <p className="sb-foot">Drag from one dot to another to wire. One second of signal, computed here in your browser.</p>
      </section>
      <aside className="sb-side" aria-label="Chosen block">
        {chosen ? (
          <>
            <div className="sb-side-head"><h2>{BLOCKS[chosen.type].name}</h2><button type="button" onClick={() => remove([chosen.id])}>Remove</button></div>
            {BLOCKS[chosen.type].params.map(([key, name, min, max, step, , unit]) => (
              <label key={key} className="sb-param">
                <span>{name}<b>{chosen.params[key]} {unit}</b></span>
                <input type="range" min={min} max={max} step={step} value={chosen.params[key]} onChange={(e) => change(key, Number(e.target.value))} />
              </label>
            ))}
            {BLOCKS[chosen.type].params.length ? null : <p>Pick one of the blocks wired into this one to change it.</p>}
            <label className="sb-param">
              <span>Time shown<b>{span} s</b></span>
              <input type="range" min="0.05" max="1" step="0.05" value={span} onChange={(e) => setSpan(Number(e.target.value))} />
            </label>
          </>
        ) : <p>Pick a block on the left to begin.</p>}
      </aside>
    </div>
    </div>
  );
}

export function BuildBench({ running }) {
  return (
    <ReactFlowProvider>
      <Bench running={running} />
    </ReactFlowProvider>
  );
}
