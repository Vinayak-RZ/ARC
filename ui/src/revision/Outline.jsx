import { useEffect, useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import "./revision.css";
import { readyConcepts, rescuePath, searchConcepts } from "./graph.js";
import { ConceptPanel, EdgePanel, PanelHome } from "./RevisionPanel.jsx";
import { PathTray } from "./PathTray.jsx";
import { useConfidence } from "./useRevision.js";

/** The same graph as a list. Phone layout, keyboard route, and the accessible alternative. */
export function Outline({ index, data, onNavigate, focus }) {
  const conf = useConfidence();
  const [sel, setSel] = useState(null);
  const [q, setQ] = useState("");
  const [pathTarget, setPathTarget] = useState(null);
  const ready = useMemo(() => readyConcepts(index, conf.solid), [index, conf.solid]);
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
      <div className="rm-body">
        <div className="rm-outline-list">
          {groups.map((g) => (
            <section key={g.sem} aria-label={`Semester ${g.sem}`}>
              <h2 className="rm-outline-sem">Sem {g.sem}</h2>
              {g.subjects.map(({ s, list }) => (
                <div key={s.id} className="rm-outline-subject">
                  <h3 className="rm-outline-subj-title">
                    <span className="rm-frame-code">{s.code}</span> {s.title}
                  </h3>
                  <ul>
                    {list.map((c) => {
                      const level = conf.map[c.id];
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
                            {level === "solid" ? (
                              <span className="rm-mark-dot is-solid" aria-label="Solid"><Check size={9} strokeWidth={3} aria-hidden /></span>
                            ) : level === "shaky" ? (
                              <span className="rm-mark-dot is-shaky" aria-label="Shaky" />
                            ) : ready.has(c.id) ? (
                              <span className="rm-mark-dot is-ready" aria-label="Ready to learn" />
                            ) : null}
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
              conf={conf}
              onSelect={(id) => setSel({ kind: "concept", id })}
              onClose={() => setPathTarget(null)}
            />
          ) : null}
          <div className="rm-panel-scroll">
          {sel?.kind === "concept" ? (
            <ConceptPanel
              index={index}
              id={sel.id}
              conf={conf}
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
            <PanelHome index={index} conf={conf} onSelect={(id) => setSel({ kind: "concept", id })} onRescue={setPathTarget} />
          )}
          </div>
        </aside>
      </div>
    </div>
  );
}
