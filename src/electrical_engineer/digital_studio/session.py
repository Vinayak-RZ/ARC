"""Digital Studio sessions: the diagram, its edits and undo, on the shared ``studio_kernel`` store."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from electrical_engineer.digital_studio.schema import StudioError, empty_diagram, parse_diagram
from electrical_engineer.digital_studio.sync import table_from_fsm
from electrical_engineer.runner.runs import project_root
from electrical_engineer.studio_kernel.session import (  # noqa: F401 - history_flags is re-exported
    SessionStore,
    history_flags,
)

MERGE_WINDOW_MS = 1500
# root is looked up through this module at call time, so tests can patch session.project_root.
STORE = SessionStore("digital_studio", "ds-", error=StudioError, merge_window_ms=MERGE_WINDOW_MS, root=lambda: project_root())


def new_session_id() -> str:
    return STORE.new_id()


def session_path(session_id: str, root: Path | None = None) -> Path:
    return STORE.path(session_id, root)


def load_session(session_id: str, root: Path | None = None) -> dict[str, Any]:
    return STORE.load(session_id, root)


def save_session(session_id: str, payload: dict[str, Any], root: Path | None = None) -> None:
    STORE.save(session_id, payload, root)


def create_session(
    title: str = "Digital Studio",
    root: Path | None = None,
    *,
    golden: str | None = None,
) -> dict[str, Any]:
    from electrical_engineer.digital_studio.goldens import GOLDENS

    diagram = empty_diagram(title)
    if golden and golden in GOLDENS:
        diagram = parse_diagram(GOLDENS[golden]())
        diagram["title"] = title
        diagram["meta"]["golden_id"] = golden
        if diagram["fsm"]["states"]:
            diagram = table_from_fsm(diagram)
    return STORE.create(
        diagram,
        author="agent" if golden else "human",
        target=golden or "blank",
        detail={"title": title},
        extra={"last_sim_revision": None, "last_sim": None},
        root=root,
    )


def list_sessions(root: Path | None = None, *, limit: int = 12) -> list[dict[str, Any]]:
    return STORE.list(root, limit=limit)


def apply_diagram(
    session_id: str,
    diagram: dict[str, Any],
    *,
    author: str,
    op: str,
    target: str | None = None,
    detail: dict[str, Any] | None = None,
    root: Path | None = None,
    auto_sync_table: bool = True,
) -> dict[str, Any]:
    parsed = parse_diagram(diagram)
    if auto_sync_table and parsed["meta"].get("sync", "from_fsm") == "from_fsm" and parsed["fsm"]["states"]:
        parsed = table_from_fsm(parsed)
    return STORE.commit(session_id, parsed, author=author, op=op, target=target, detail=detail, root=root)


def undo(session_id: str, *, author: str = "human", root: Path | None = None) -> dict[str, Any]:
    return STORE.undo(session_id, author=author, root=root)


def redo(session_id: str, *, author: str = "human", root: Path | None = None) -> dict[str, Any]:
    return STORE.redo(session_id, author=author, root=root)


def store_sim_result(
    session_id: str,
    result: dict[str, Any],
    *,
    root: Path | None = None,
) -> dict[str, Any]:
    with STORE.lock(root):
        payload = load_session(session_id, root)
        payload["last_sim"] = result
        payload["last_sim_revision"] = payload.get("revision")
        save_session(session_id, payload, root)
    return payload
