"""Saved sessions with op log, undo/redo and presence, on the shared kernel store."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from electrical_engineer.studio_kernel.session import SessionStore

from .schema import StudioError, empty_diagram, parse_diagram

STORE = SessionStore("example_studio", "ex-", error=StudioError, merge_window_ms=1500)


def create_session(title: str = "Untitled", *, author: str = "agent", root: Path | None = None) -> dict[str, Any]:
    return STORE.create(empty_diagram(title), author=author, target="blank", root=root)


def set_values(session_id: str, values: dict[str, Any], *, author: str, root: Path | None = None) -> dict[str, Any]:
    current = STORE.load(session_id, root=root)["diagram"]
    diagram = parse_diagram({**current, **values})
    return STORE.commit(session_id, diagram, author=author, op="set", target=",".join(sorted(values)), root=root)
