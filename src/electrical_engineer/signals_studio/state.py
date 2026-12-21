"""The one shared Signals Studio state, on disk so the web server and the MCP process both see it.

Layout under ``<project>/.electrical-engineer/signals_studio/``:

- ``state.json``: revision, which view is open, whether the animation runs, every view's
  parameters, and a short log of who changed what. Each change bumps the revision; the open
  studio polls it and applies anything newer.
- ``history.json``: undo and redo stacks of every view's parameters (up to ``UNDO_KEEP`` steps).
  Kept apart so the studio's once-a-second poll stays small; ``state.json`` carries only the
  counts, ``undo`` and ``redo``, for the toolbar buttons.

Writes go to a temporary file and are renamed into place, so a reader never sees half a file.
"""

from __future__ import annotations

import json
import os
import time
from pathlib import Path
from typing import Any

from electrical_engineer.runner.runs import project_root
from electrical_engineer.signals_studio.schema import (
    VIEWS,
    SignalsStudioError,
    defaults,
    validate_patch,
)

LOG_KEEP = 50
UNDO_KEEP = 30


def _dir(root: Path | None) -> Path:
    d = (root or project_root()) / ".electrical-engineer" / "signals_studio"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _read(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def _write(path: Path, data: dict[str, Any]) -> None:
    tmp = path.with_suffix(f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    os.replace(tmp, path)


def _now_ms() -> int:
    return int(time.time() * 1000)


def _fresh() -> dict[str, Any]:
    return {
        "revision": 0,
        "updated_at_ms": _now_ms(),
        "last_author": "human",
        "view": VIEWS[0],
        "running": False,
        "views": defaults(),
        "log": [],
    }


def load_state(root: Path | None = None) -> dict[str, Any]:
    """Current state; defaults when there is none yet. Views missing from an older file get defaults."""
    data = _read(_dir(root) / "state.json") or _fresh()
    base = defaults()
    views = data.get("views") if isinstance(data.get("views"), dict) else {}
    data["views"] = {v: {**base[v], **(views.get(v) or {})} for v in VIEWS}
    if data.get("view") not in VIEWS:
        data["view"] = VIEWS[0]
    return data


def _snapshot(views: dict[str, Any]) -> dict[str, Any]:
    return json.loads(json.dumps(views))


def _history(root: Path | None) -> dict[str, list[dict[str, Any]]]:
    data = _read(_dir(root) / "history.json") or {}
    return {k: [x for x in data.get(k) or [] if isinstance(x, dict)] for k in ("undo", "redo")}


def _commit(
    state: dict[str, Any],
    author: str,
    entry: dict[str, Any],
    root: Path | None,
    *,
    before: dict[str, Any] | None = None,
    history: dict[str, list[dict[str, Any]]] | None = None,
) -> dict[str, Any]:
    """Write a change. ``before`` (the views as they were) becomes an undo step when the views moved;
    ``history`` replaces the stacks outright (undo and redo pass their own)."""
    if history is None and before is not None and before != state["views"]:
        history = _history(root)
        history["undo"] = (history["undo"] + [before])[-UNDO_KEEP:]
        history["redo"] = []
    if history is not None:
        _write(_dir(root) / "history.json", history)
        state["undo"], state["redo"] = len(history["undo"]), len(history["redo"])
    state["revision"] = int(state.get("revision") or 0) + 1
    state["updated_at_ms"] = _now_ms()
    state["last_author"] = author
    state["log"] = (state.get("log") or [])[-(LOG_KEEP - 1) :] + [
        {"revision": state["revision"], "at_ms": state["updated_at_ms"], "author": author, **entry}
    ]
    _write(_dir(root) / "state.json", state)
    return state


def _author(author: str) -> str:
    if author not in ("human", "agent"):
        raise SignalsStudioError('author must be "human" or "agent"')
    return author


def apply_change(
    *,
    author: str,
    view: str | None = None,
    params: dict[str, Any] | None = None,
    show: bool = False,
    running: bool | None = None,
    op: str = "set",
    root: Path | None = None,
) -> dict[str, Any]:
    """Change one view's parameters and/or which view is open and whether it animates.

    Validates everything first; on any error nothing is written. Returns the new state plus
    ``changed``, the fields whose values actually moved.
    """
    author = _author(author)
    state = load_state(root)
    before = _snapshot(state["views"])
    changed: dict[str, Any] = {}
    if view is not None and view not in VIEWS:
        raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
    if params:
        if view is None:
            raise SignalsStudioError("give the view whose params to change")
        state["views"][view], changed = validate_patch(view, state["views"][view], params)
    moved_view = show and view is not None and state["view"] != view
    if show and view is not None:
        state["view"] = view
    if running is not None:
        if not isinstance(running, bool):
            raise SignalsStudioError("running must be true or false")
        moved_running = state.get("running") != running
        state["running"] = running
    else:
        moved_running = False
    if not (changed or moved_view or moved_running):
        state["changed"] = {}
        return state
    entry: dict[str, Any] = {"op": op, "view": view or state["view"]}
    if changed:
        entry["changed"] = changed
    if moved_view:
        entry["opened"] = view
    if moved_running:
        entry["running"] = running
    state = _commit(state, author, entry, root, before=before)
    state["changed"] = changed
    return state


def reset(*, author: str, view: str | None = None, root: Path | None = None) -> dict[str, Any]:
    """Put one view (or every view) back to its defaults."""
    author = _author(author)
    state = load_state(root)
    before = _snapshot(state["views"])
    base = defaults()
    if view is not None and view not in VIEWS:
        raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
    for v in [view] if view else VIEWS:
        state["views"][v] = base[v]
    state["running"] = False
    return _commit(state, author, {"op": "reset", "view": view or "all"}, root, before=before)


def step_history(direction: str, *, author: str, root: Path | None = None) -> dict[str, Any]:
    """Undo or redo one change to the views' parameters (``direction`` is "undo" or "redo").

    Which view is open and whether the animation runs are left as they are. Raises
    ``SignalsStudioError`` when there is nothing to undo or redo.
    """
    if direction not in ("undo", "redo"):
        raise SignalsStudioError('direction must be "undo" or "redo"')
    author = _author(author)
    state = load_state(root)
    history = _history(root)
    other = "redo" if direction == "undo" else "undo"
    if not history[direction]:
        raise SignalsStudioError(f"nothing to {direction}")
    target = history[direction].pop()
    history[other] = (history[other] + [_snapshot(state["views"])])[-UNDO_KEEP:]
    base = defaults()
    restored = {v: {**base[v], **(target.get(v) or {})} for v in VIEWS}
    changed_views = [v for v in VIEWS if restored[v] != state["views"][v]]
    state["views"] = restored
    entry: dict[str, Any] = {"op": direction, "view": changed_views[0] if len(changed_views) == 1 else state["view"]}
    if changed_views:
        entry["views"] = changed_views
    return _commit(state, author, entry, root, history=history)
