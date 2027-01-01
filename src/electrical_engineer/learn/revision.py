"""Revision graph: curated concepts and prerequisite edges, plus local feedback."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

from electrical_engineer.learn.curriculum import load_curriculum
from electrical_engineer.runner.runs import project_root

_PATH = Path(__file__).with_name("revision_graph.yaml")
_KINDS = frozenset({"needs", "helps"})
_NOTE_FIELDS = ("idea", "remember", "watch")
_MAX_FEEDBACK = 2000
REASONS = frozenset(
    {
        "wrong_edge",
        "wrong_direction",
        "should_be_helps",
        "reason_off",
        "remove_edge",
        "wrong_semester",
        "wrong_subject",
        "note_needs_work",
        "remove_concept",
        "add_edge",
        "wrong_note",
        "unnecessary",
        "should_be_needs",
        "other",
    }
)


@lru_cache(maxsize=1)
def _read() -> dict[str, Any]:
    data = yaml.safe_load(_PATH.read_text(encoding="utf-8")) or {}
    if not isinstance(data, dict):
        raise TypeError("revision_graph.yaml must be a mapping")
    return data


def load_graph() -> dict[str, Any]:
    return _read()


def note_words(concept: dict[str, Any]) -> int:
    return sum(len(str(concept.get(f, "")).split()) for f in _NOTE_FIELDS)


def _subject_index() -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for sem in load_curriculum().get("semesters") or []:
        for subj in sem.get("subjects") or []:
            out[str(subj["id"])] = {
                "id": str(subj["id"]),
                "code": subj.get("code"),
                "title": subj.get("title"),
                "sem": int(sem["n"]),
            }
    return out


def validate(data: dict[str, Any], subjects: dict[str, dict[str, Any]] | None = None) -> list[str]:
    errs: list[str] = []
    subjects = subjects if subjects is not None else _subject_index()
    lanes = data.get("lanes") or {}
    concepts = data.get("concepts") or []
    ids: set[str] = set()
    sem_of: dict[str, int] = {}
    for c in concepts:
        cid = str(c.get("id") or "")
        if not cid:
            errs.append("concept without id")
            continue
        if cid in ids:
            errs.append(f"duplicate concept {cid}")
        ids.add(cid)
        subj = subjects.get(str(c.get("subject")))
        if subj is None:
            errs.append(f"{cid}: unknown subject {c.get('subject')}")
        else:
            sem_of[cid] = subj["sem"]
        if c.get("lane") not in lanes:
            errs.append(f"{cid}: unknown lane {c.get('lane')}")
        if not c.get("title"):
            errs.append(f"{cid}: missing title")
        for f in _NOTE_FIELDS:
            if not str(c.get(f) or "").strip():
                errs.append(f"{cid}: missing note field {f}")
        forms = c.get("formulas") or []
        if not forms:
            errs.append(f"{cid}: needs at least one formula")
        for row in forms:
            if not str(row.get("label") or "").strip() or not str(row.get("tex") or "").strip():
                errs.append(f"{cid}: formula needs a label and tex")
        words = note_words(c)
        if not 30 <= words <= 200:
            errs.append(f"{cid}: note has {words} words, expected 30 to 200")
    seen: set[tuple[str, str]] = set()
    graph: dict[str, list[str]] = {i: [] for i in ids}
    for e in data.get("edges") or []:
        a, b = str(e.get("from")), str(e.get("to"))
        if a not in ids or b not in ids:
            errs.append(f"edge {a}->{b}: unknown concept")
            continue
        if a == b:
            errs.append(f"edge {a}->{b}: self loop")
        if (a, b) in seen:
            errs.append(f"edge {a}->{b}: duplicate")
        seen.add((a, b))
        if e.get("kind") not in _KINDS:
            errs.append(f"edge {a}->{b}: bad kind {e.get('kind')}")
        if not str(e.get("why") or "").strip():
            errs.append(f"edge {a}->{b}: missing why")
        if sem_of.get(a, 0) > sem_of.get(b, 99):
            errs.append(f"edge {a}->{b}: goes backward in semesters")
        graph[a].append(b)
    # cycle check
    state: dict[str, int] = {}

    def visit(n: str) -> bool:
        state[n] = 1
        for m in graph[n]:
            if state.get(m) == 1 or (state.get(m) is None and visit(m)):
                return True
        state[n] = 2
        return False

    for n in sorted(ids):
        if state.get(n) is None and visit(n):
            errs.append(f"cycle through {n}")
            break
    return errs


def payload() -> dict[str, Any]:
    data = load_graph()
    subjects = _subject_index()
    concepts = []
    used: dict[str, dict[str, Any]] = {}
    for c in data.get("concepts") or []:
        s = subjects[str(c["subject"])]
        used[s["id"]] = s
        concepts.append(
            {
                "id": c["id"],
                "title": c["title"],
                "subject": c["subject"],
                "lane": c["lane"],
                "sem": s["sem"],
                "idea": c["idea"],
                "remember": c["remember"],
                "watch": c["watch"],
                "formulas": [
                    {"label": str(f["label"]), "tex": str(f["tex"])} for f in c.get("formulas") or []
                ],
                "words": note_words(c),
            }
        )
    edges = [
        {
            "from": e["from"],
            "to": e["to"],
            "kind": e["kind"],
            "why": e["why"],
            "src": e.get("src", "assumed"),
        }
        for e in data.get("edges") or []
    ]
    lanes = [{"id": k, "label": v} for k, v in (data.get("lanes") or {}).items()]
    return {
        "schema": data.get("schema"),
        "lanes": lanes,
        "subjects": sorted(used.values(), key=lambda s: (s["sem"], str(s["code"]))),
        "concepts": concepts,
        "edges": edges,
    }


def feedback_path(cwd: Path | None = None) -> Path:
    return project_root(cwd) / ".electrical-engineer" / "learn" / "revision_feedback.jsonl"


def add_feedback(root: Path, body: dict[str, Any]) -> dict[str, Any]:
    reason = str(body.get("reason") or "")
    if reason not in REASONS:
        raise ValueError("unknown reason")
    entry: dict[str, Any] = {
        "at": datetime.now(UTC).isoformat(timespec="seconds"),
        "reason": reason,
        "concept": str(body.get("concept") or "")[:80] or None,
        "from": str(body.get("from") or "")[:80] or None,
        "to": str(body.get("to") or "")[:80] or None,
        "kind": str(body.get("kind") or "")[:20] or None,
        "comment": str(body.get("comment") or "")[:500],
    }
    ids = {c["id"] for c in load_graph().get("concepts") or []}
    for k in ("concept", "from", "to"):
        if entry[k] and entry[k] not in ids:
            raise ValueError(f"unknown concept {entry[k]}")
    path = feedback_path(root)
    path.parent.mkdir(parents=True, exist_ok=True)
    existing = path.read_text(encoding="utf-8").count("\n") if path.is_file() else 0
    if existing >= _MAX_FEEDBACK:
        raise ValueError("feedback file is full")
    with path.open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
    return entry


def list_feedback(root: Path) -> list[dict[str, Any]]:
    path = feedback_path(root)
    if not path.is_file():
        return []
    out = []
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            out.append(json.loads(line))
        except ValueError:
            continue
    return out
