import { useEffect, useMemo, useRef, useState } from "react";
import { useResizable } from "../shell/useResizable.js";
import { Splitter } from "../shell/Splitter.jsx";
import { Search } from "lucide-react";
import "./revision.css";
import { rescuePath, searchConcepts } from "./graph.js";
import { ConceptPanel, EdgePanel, PanelHome } from "./RevisionPanel.jsx";
import { PathTray } from "./PathTray.jsx";

/** The same graph as a list. Phone layout, keyboard route, and the accessible alternative. */
export function Outline({ index, data, onNavigate, focus }) {
  const bodyRef = useRef(null);
  const panelSplit = useResizable({
    key: "revision.panel", cssVar: "--rv-panel-w", axis: "x", defaultPx: 348, minPx: 280, maxPx: 720,
    side: "end", containerRef: bodyRef, minOtherPx: 360,
  });
  const [sel, setSel] = useState(null);
  const [q, setQ] = useState("");
  const [pathTarget, setPathTarget] = useState(null);
  const hits = useMemo(() => new Set(searchConcepts(index, q, 50)), [index, q]);
  const pathIds = useMemo(() => (pathTarget ? rescuePath(index, pathTarget) : []), [index, pathTarget]);

  useEffect(() => {
    if (focus && index.byId.has(focus)) setSel({ kind: "concept", id: focus });
  }, [focus, index]);

  const groups = useMemo(() => {
    const out = [];
    for (const s of data.subjects) {
      let list = [...index.byId.values()].filter((c) => c.subject === s.id);
      if (q.trim()) list = list.filter((c) => hits.has(c.id));
      if (!list.length) continue;
      let sem = out.find((g) => g.sem === s.sem);
      if (!sem) {
        sem = { sem: s.sem, subjects: [] };
        out.push(sem);
      }
      sem.subjects.push({ s, list });
    }
    return out;
  }, [data, index, q, hits]);

  return (
    <div className="rm-root is-outline" data-testid="rm-outline">
      <div className="rm-toolbar">
        <div className="rm-search">
          <Search size={14} aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search concepts"
            aria-label="Search concepts"
          />
        </div>
      </div>
      <div className="rm-body" ref={bodyRef}>
        <div className="rm-outline-list">
          {groups.map((g) => (
            <section key={g.sem} aria-label={`Semester ${g.sem}`}>
              <h2 className="rm-outline-sem">Semester {g.sem}</h2>
              {g.subjects.map(({ s, list }) => (
                <div key={s.id} className="rm-outline-subject">
                  <h3 className="rm-outline-subj-title">
                    <span className="rm-frame-code">{s.code}</span> {s.title}
                  </h3>
                  <ul>
                    {list.map((c) => {
                      return (
                        <li key={c.id}>
                          <button
                            type="button"
                            className={`rm-outline-row${sel?.id === c.id ? " is-selected" : ""}`}
                            aria-current={sel?.id === c.id ? "true" : undefined}
                            onClick={() => setSel({ kind: "concept", id: c.id })}
                          >
                            <span className={`rm-dot lane-${c.lane}`} aria-hidden="true" />
                            <span className="rm-outline-title">{c.title}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          ))}
          {!groups.length ? <p className="rm-empty">No concept matches that search.</p> : null}
        </div>
        <aside className="rm-panel" aria-label="Concept details">
          {pathTarget ? (
            <PathTray
              index={index}
              target={pathTarget}
              ids={pathIds}
              onSelect={(id) => setSel({ kind: "concept", id })}
              onClose={() => setPathTarget(null)}
            />
          ) : null}
          <div className="rm-panel-scroll">
          {sel?.kind === "concept" ? (
            <ConceptPanel
              index={index}
              id={sel.id}
              onSelect={(id) => setSel({ kind: "concept", id })}
              onSelectEdge={(e) => setSel({ kind: "edge", edge: e })}
              onRescue={setPathTarget}
              onNavigate={onNavigate}
              onClose={() => setSel(null)}
            />
          ) : sel?.kind === "edge" ? (
            <EdgePanel
              index={index}
              edge={sel.edge}
              onSelect={(id) => setSel({ kind: "concept", id })}
              onClose={() => setSel(null)}
            />
          ) : (
            <PanelHome index={index} />
          )}
          </div>
        </aside>
        <Splitter
          resizable={panelSplit}
          label="Resize concept panel"
          media="(min-width: 861px)"
          frameStyle={{ position: "absolute", top: 0, bottom: 0, right: 0, width: "var(--rv-panel-w, var(--rm-panel-w))" }}
        />
      </div>
    </div>
  );
}
