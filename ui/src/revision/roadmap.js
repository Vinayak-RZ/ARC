// Pure logic for the roadmap views: stage order, topic order inside a stage, and what a selection lights up.
import { rescuePath, traverse } from "./graph.js";

/** Areas in study order. No hard prerequisite points backwards along this list (roadmap.test.js). */
export const STAGES = ["maths", "electronics", "signals", "circuits", "control", "machines", "measure", "power", "pe"];

/** The board groups the same stages into three columns. */
export const COLUMNS = [
  { id: "foundations", label: "Foundations", lanes: ["maths", "electronics", "signals"] },
  { id: "core", label: "Core", lanes: ["circuits", "control"] },
  { id: "applied", label: "Applied", lanes: ["machines", "measure", "power", "pe"] },
];

/** All topics in one study order: a topic comes after everything it needs, otherwise by semester and data order. */
function studyOrder(index) {
  const needsOf = (id) => (index.inn.get(id) || []).filter((e) => e.kind === "needs").map((e) => e.from);
  const left = [...index.byId.keys()].sort(
    (a, b) => index.byId.get(a).sem - index.byId.get(b).sem || index.order.get(a) - index.order.get(b),
  );
  const rank = new Map();
  while (left.length) {
    const at = left.findIndex((id) => needsOf(id).every((n) => rank.has(n)));
    const [id] = left.splice(Math.max(at, 0), 1); // a cycle would be a data error; still show the topic
    rank.set(id, rank.size);
  }
  return rank;
}

/** Every stage with its topics, prerequisites first, and the earlier stages it leans on. */
export function buildStages(index) {
  const rank = studyOrder(index);
  return STAGES.filter((lane) => index.lanes.has(lane)).map((lane, i) => {
    const topics = [...index.byId.values()]
      .filter((c) => c.lane === lane)
      .sort((a, b) => rank.get(a.id) - rank.get(b.id));
    const from = new Set();
    for (const t of topics) {
      for (const e of index.inn.get(t.id) || []) {
        const other = index.byId.get(e.from).lane;
        if (e.kind === "needs" && other !== lane) from.add(other);
      }
    }
    return { lane, n: i + 1, label: index.lanes.get(lane).label, topics, buildsOn: STAGES.filter((l) => from.has(l)) };
  });
}

/** The lesson to offer beside a stage: the first one, in study order, that is not finished yet. */
export function stageLesson(stage, lessonsFor, finished = () => false) {
  const all = stage.topics.flatMap((t) => lessonsFor(t.id));
  return all.find((l) => !finished(l.id)) || all[0] || null;
}

/** For a selected topic: the numbered steps that lead to it, and the topics that need it next. */
export function highlight(index, id) {
  if (!id) return null;
  return {
    steps: new Map(rescuePath(index, id).map((x, i) => [x, i + 1])),
    next: new Set(traverse(index, id, "unlocks", { depth: 1, kinds: ["needs"] }).nodes.keys()),
  };
}
