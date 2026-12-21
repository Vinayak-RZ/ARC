"""Control Studio sessions: the diagram, its edits and undo, on the shared ``studio_kernel`` store."""

from __future__ import annotations

import time
from pathlib import Path
from typing import Any

from electrical_engineer.control_studio.layout import layout_chain
from electrical_engineer.control_studio.schema import StudioError, empty_diagram, parse_diagram
from electrical_engineer.runner.runs import project_root
from electrical_engineer.studio_kernel.session import SessionStore

# root is looked up through this module at call time, so tests can patch session.project_root.
STORE = SessionStore("control_studio", "cs-", error=StudioError, root=lambda: project_root())


def new_session_id() -> str:
    return STORE.new_id()


def run_session_id(run_id: str) -> str:
    """Stable control-studio session per saved run (one plant per problem run)."""
    rid = "".join(c for c in run_id if c.isalnum() or c in "-_")[:48]
    return f"cs-run-{rid}"


def _unity_plant_diagram(*, k: float, tau: float, title: str) -> dict[str, Any]:
    from electrical_engineer.control_studio.goldens import unity_first_order

    diagram = parse_diagram(unity_first_order())
    diagram["title"] = title
    for block in diagram.get("blocks") or []:
        if block.get("id") == "G" and block.get("type") == "plant_first_order":
            block.setdefault("params", {})["k"] = float(k)
            block["params"]["tau"] = float(tau)
    pole = 1.0 / float(tau) if tau else 1.0
    diagram["meta"] = {
        "unity_feedback": {
            "blocks": [
                {"id": "G", "tf": f"{float(k)}/(s+{pole:g})"},
                {"id": "H", "tf": "1"},
            ],
            "unity_feedback": {"forward": "G", "feedback": "H", "negative": True},
        }
    }
    return layout_chain(diagram)


def ensure_run_session(
    session_id: str,
    title: str,
    root: Path | None = None,
    *,
    plant_k: float,
    plant_tau: float,
) -> dict[str, Any]:
    if STORE.path(session_id, root).is_file():
        return STORE.load(session_id, root)
    return STORE.create(
        _unity_plant_diagram(k=plant_k, tau=plant_tau, title=title),
        author="agent",
        target="problem_plant",
        detail={"k": plant_k, "tau": plant_tau},
        session_id=session_id,
        extra={"run_binding": {"plant_k": plant_k, "plant_tau": plant_tau}},
        presence_author="agent",
        root=root,
    )


def session_path(session_id: str, root: Path | None = None) -> Path:
    return STORE.path(session_id, root)


def load_session(session_id: str, root: Path | None = None) -> dict[str, Any]:
    return STORE.load(session_id, root)


def save_session(session_id: str, payload: dict[str, Any], root: Path | None = None) -> None:
    STORE.save(session_id, payload, root)


def create_session(
    title: str = "Control Studio",
    root: Path | None = None,
    *,
    golden: str | None = None,
) -> dict[str, Any]:
    from electrical_engineer.control_studio.goldens import GOLDENS

    diagram = empty_diagram(title)
    if golden and golden in GOLDENS:
        diagram = parse_diagram(GOLDENS[golden]())
        diagram["title"] = title
        diagram = layout_chain(diagram)
    return STORE.create(
        diagram, author="agent" if golden else "human", target=golden or "blank", detail={"title": title}, root=root
    )


def _listed(sid: str, title: str) -> bool:
    low = f"{sid} {title}".lower()
    return title != sid and not low.startswith("unmatched") and "scratch" not in low and "unmatched-cosolver" not in low


def list_sessions(root: Path | None = None, *, limit: int = 12) -> list[dict[str, Any]]:
    return STORE.list(root, limit=limit, keep=_listed)


def apply_diagram(
    session_id: str,
    diagram: dict[str, Any],
    *,
    author: str,
    op: str,
    target: str | None = None,
    detail: dict[str, Any] | None = None,
    root: Path | None = None,
) -> dict[str, Any]:
    return STORE.commit(
        session_id, parse_diagram(diagram), author=author, op=op, target=target, detail=detail, agent_hold_ms=8000, root=root
    )


def add_note(
    session_id: str,
    block_id: str,
    text: str,
    *,
    author: str = "human",
    root: Path | None = None,
) -> dict[str, Any]:
    payload = load_session(session_id, root)
    diagram = payload["diagram"]
    note = {
        "id": f"note-{len(diagram.get('notes') or []) + 1}",
        "block_id": block_id,
        "text": text,
        "author": author if author in ("human", "agent") else "human",
        "ts_ms": int(time.time() * 1000),
    }
    diagram.setdefault("notes", []).append(note)
    return apply_diagram(session_id, diagram, author=author, op="add_note", root=root)


def undo(session_id: str, *, author: str = "human", root: Path | None = None) -> dict[str, Any]:
    return STORE.undo(session_id, author=author, root=root)


def redo(session_id: str, *, author: str = "human", root: Path | None = None) -> dict[str, Any]:
    return STORE.redo(session_id, author=author, root=root)


def auto_layout(diagram: dict[str, Any]) -> dict[str, Any]:
    return layout_chain(parse_diagram(diagram))


def add_block(diagram: dict[str, Any], block: dict[str, Any]) -> dict[str, Any]:
    d = parse_diagram(diagram)
    d["blocks"].append(block)
    return parse_diagram(d)


def connect(diagram: dict[str, Any], wire: dict[str, Any]) -> dict[str, Any]:
    d = parse_diagram(diagram)
    d["wires"].append(wire)
    return parse_diagram(d)


def set_param(diagram: dict[str, Any], block_id: str, params: dict[str, Any]) -> dict[str, Any]:
    d = parse_diagram(diagram)
    for b in d["blocks"]:
        if b["id"] == block_id:
            b["params"] = {**(b.get("params") or {}), **params}
            break
    else:
        raise StudioError(f"block {block_id} missing")
    return parse_diagram(d)
