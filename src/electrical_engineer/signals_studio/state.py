"""Signals Studio workspaces, on the shared kernel ``SessionStore`` (op log, undo/redo, presence).

A workspace holds every view's parameters (the undoable "diagram"), plus which view is open and
whether it animates (navigation: logged, not undo steps), notes, and an optional run binding.
``default`` is the one shared workspace the studio opens with, so a student and an agent who
name no workspace share it as before. A run gets its own (``run-<run_id>``).

Files under ``<project>/.electrical-engineer/signals_studio/``: ``sg-<workspace>.json`` per
workspace, and ``results/<workspace>.json`` for the readouts the open browser last reported. An
older single ``state.json`` is copied into the default workspace the first time it is opened.

``load_state`` returns the flat shape the studio page has always read (``revision``, ``view``,
``running``, ``views``, ``log``, ``last_author``) plus ``workspace``, ``can_undo``, ``can_redo``,
``notes`` and ``run_binding``.
"""

from __future__ import annotations

import json
import os
import re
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
from electrical_engineer.studio_kernel.session import SessionStore, studio_dir

DEFAULT = "default"
PREFIX = "sg-"
LOG_SHOWN = 50
NOTES_KEEP = 100
# Slider drags on one field within this window are one undo step.
MERGE_WINDOW_MS = 1500

# root is looked up through this module at call time, so tests can patch state.project_root.
STORE = SessionStore("signals_studio", PREFIX, error=SignalsStudioError, merge_window_ms=MERGE_WINDOW_MS, root=lambda: project_root())

_WS = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def _now_ms() -> int:
    return int(time.time() * 1000)


def _root(root: Path | None) -> Path:
    return root or project_root()


def workspace_id(workspace: str | None) -> str:
    """``default`` / ``run-x`` / ``sg-abc`` → the session id on disk (``sg-default``, ...)."""
    ws = str(workspace or DEFAULT)
    if not _WS.match(ws):
        raise SignalsStudioError("workspace names use letters, digits, '-' and '_' (at most 64)")
    return ws if ws.startswith(PREFIX) else PREFIX + ws


def _short(sid: str) -> str:
    return sid.removeprefix(PREFIX)


def _complete(views: Any) -> dict[str, Any]:
    base = defaults()
    views = views if isinstance(views, dict) else {}
    return {v: {**base[v], **(views.get(v) or {})} for v in VIEWS}


def _legacy(root: Path) -> dict[str, Any] | None:
    path = studio_dir("signals_studio", root) / "state.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def _ensure(sid: str, root: Path | None, *, title: str | None = None, run_id: str | None = None) -> dict[str, Any]:
    try:
        return STORE.load(sid, root)
    except SignalsStudioError:
        pass
    old = _legacy(_root(root)) if sid == PREFIX + DEFAULT else None
    extra: dict[str, Any] = {
        "view": (old or {}).get("view") if (old or {}).get("view") in VIEWS else VIEWS[0],
        "running": bool((old or {}).get("running")),
        "notes": [],
    }
    if run_id:
        extra["run_binding"] = {"run_id": run_id}
    diagram = {"title": title or ("Default workspace" if sid == PREFIX + DEFAULT else _short(sid)), "views": _complete((old or {}).get("views"))}
    detail = {"migrated": "state.json"} if old else None
    return STORE.create(diagram, author="human", target="workspace", detail=detail, session_id=sid, extra=extra, root=root)


def _flat(payload: dict[str, Any], sid: str) -> dict[str, Any]:
    diagram = payload.get("diagram") or {}
    log = []
    for e in [e for e in payload.get("op_log") or [] if e.get("op") != "create"][-LOG_SHOWN:]:
        row = {"revision": int(str(e.get("id", "op-0")).removeprefix("op-") or 0), "at_ms": e.get("ts_ms"), "author": e.get("author"), "op": e.get("op")}
        row.update(e.get("detail") or {})
        log.append(row)
    view = payload.get("view") if payload.get("view") in VIEWS else VIEWS[0]
    return {
        "workspace": _short(sid),
        "title": diagram.get("title") or _short(sid),
        "revision": int(payload.get("revision") or 0),
        "updated_at_ms": payload.get("updated_at_ms"),
        "last_author": (payload.get("presence") or {}).get("last_author") or "human",
        "view": view,
        "running": bool(payload.get("running")),
        "views": _complete(diagram.get("views")),
        "log": log,
        "notes": list(payload.get("notes") or []),
        "run_binding": payload.get("run_binding"),
        "can_undo": len(payload.get("undo_stack") or []) > 1,
        "can_redo": bool(payload.get("redo_stack")),
    }


def load_state(root: Path | None = None, *, workspace: str | None = None) -> dict[str, Any]:
    """A workspace's state (created with defaults the first time it is named)."""
    sid = workspace_id(workspace)
    return _flat(_ensure(sid, root), sid)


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
    workspace: str | None = None,
    root: Path | None = None,
) -> dict[str, Any]:
    """Change one view's parameters (an undo step) and/or which view is open and whether it animates.

    Everything is validated first; on any error nothing is written. Returns the new state plus
    ``changed``, the fields whose values actually moved.
    """
    author = _author(author)
    sid = workspace_id(workspace)
    payload = _ensure(sid, root)
    if view is not None and view not in VIEWS:
        raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
    if running is not None and not isinstance(running, bool):
        raise SignalsStudioError("running must be true or false")
    changed: dict[str, Any] = {}
    views = _complete((payload.get("diagram") or {}).get("views"))
    if params:
        if view is None:
            raise SignalsStudioError("give the view whose params to change")
        views[view], changed = validate_patch(view, views[view], params)
    moved_view = show and view is not None and payload.get("view") != view
    moved_running = running is not None and bool(payload.get("running")) != running
    def nav(p: dict[str, Any]) -> None:
        if moved_view:
            p["view"] = view
        if moved_running:
            p["running"] = running

    detail: dict[str, Any] = {"view": view or payload.get("view")}
    if moved_view:
        detail["opened"] = view
    if moved_running:
        detail["running"] = running
    if changed:
        detail["changed"] = changed
        diagram = {**(payload.get("diagram") or {}), "views": views}
        target = f"{view}:{','.join(sorted(changed))}"
        STORE.commit(sid, diagram, author=author, op=op, target=target, detail=detail, agent_hold_ms=4000, also=nav, root=root)
    elif moved_view or moved_running:
        STORE.update(sid, nav, author=author, op=op, detail=detail, root=root)
    state = load_state(root, workspace=sid)
    state["changed"] = changed
    return state


def reset(*, author: str, view: str | None = None, workspace: str | None = None, root: Path | None = None) -> dict[str, Any]:
    """Put one view (or every view) back to its defaults: one undo step."""
    author = _author(author)
    if view is not None and view not in VIEWS:
        raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
    sid = workspace_id(workspace)
    payload = _ensure(sid, root)
    base = defaults()
    views = _complete((payload.get("diagram") or {}).get("views"))
    for v in [view] if view else VIEWS:
        views[v] = base[v]
    STORE.commit(sid, {**payload["diagram"], "views": views}, author=author, op="reset", target=None, detail={"view": view or "all"}, root=root)
    if payload.get("running"):
        STORE.update(sid, lambda p: p.update(running=False), author=author, op="show", detail={"running": False}, root=root)
    return load_state(root, workspace=sid)


def undo(*, author: str = "human", workspace: str | None = None, root: Path | None = None) -> dict[str, Any]:
    sid = workspace_id(workspace)
    _ensure(sid, root)
    STORE.undo(sid, author=_author(author), root=root)
    return load_state(root, workspace=sid)


def redo(*, author: str = "human", workspace: str | None = None, root: Path | None = None) -> dict[str, Any]:
    sid = workspace_id(workspace)
    _ensure(sid, root)
    STORE.redo(sid, author=_author(author), root=root)
    return load_state(root, workspace=sid)


def open_workspace(
    workspace: str | None = None, *, title: str | None = None, run_id: str | None = None, root: Path | None = None
) -> dict[str, Any]:
    """Open (creating if new) a named workspace, or a run's (``run-<run_id>``)."""
    if run_id:
        rid = str(run_id)
        if not _WS.match(rid):
            raise SignalsStudioError("run_id uses letters, digits, '-' and '_'")
        workspace = f"run-{rid}"
    sid = workspace_id(workspace or f"w{_now_ms():x}")
    _ensure(sid, root, title=title or (f"Run {run_id}" if run_id else None), run_id=str(run_id) if run_id else None)
    return load_state(root, workspace=sid)


def list_workspaces(root: Path | None = None, *, limit: int = 20) -> list[dict[str, Any]]:
    _ensure(PREFIX + DEFAULT, root)
    rows = STORE.list(root, limit=limit)
    for row in rows:
        row["workspace"] = _short(row.pop("session_id"))
    return rows


def add_note(text: str, *, author: str, view: str | None = None, workspace: str | None = None, root: Path | None = None) -> dict[str, Any]:
    author = _author(author)
    text = str(text or "").strip()
    if not text or len(text) > 2000:
        raise SignalsStudioError("a note is 1 to 2000 characters")
    if view is not None and view not in VIEWS:
        raise SignalsStudioError(f"unknown view {view!r}")
    sid = workspace_id(workspace)
    _ensure(sid, root)
    note = {"at_ms": _now_ms(), "author": author, "view": view, "text": text}

    def add(p: dict[str, Any]) -> None:
        p["notes"] = (list(p.get("notes") or []) + [note])[-NOTES_KEEP:]

    STORE.update(sid, add, author=author, op="note", detail={"view": view}, root=root)
    return load_state(root, workspace=sid)


# --- readouts the open browser reported (kept apart: reporting them never bumps the revision) ---


def _results_path(sid: str, root: Path | None) -> Path:
    d = studio_dir("signals_studio", _root(root)) / "results"
    d.mkdir(exist_ok=True)
    return d / f"{sid}.json"


def save_results(view: str, revision: int, readouts: list[dict[str, Any]], root: Path | None = None, *, workspace: str | None = None) -> None:
    """Record the readouts the open studio computed for ``view`` at ``revision``."""
    if view not in VIEWS:
        raise SignalsStudioError(f"unknown view {view!r}")
    if not isinstance(readouts, list) or len(readouts) > 32:
        raise SignalsStudioError("readouts must be a list of at most 32 items")
    clean = [
        {k: r.get(k) for k in ("id", "label", "value", "text", "unit", "status", "reason", "solver") if k in r}
        for r in readouts
        if isinstance(r, dict)
    ]
    path = _results_path(workspace_id(workspace), root)
    data = load_results(root, workspace=workspace)
    data[view] = {"revision": int(revision), "at_ms": _now_ms(), "readouts": clean}
    tmp = path.with_suffix(f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    os.replace(tmp, path)


def load_results(root: Path | None = None, *, workspace: str | None = None) -> dict[str, Any]:
    try:
        data = json.loads(_results_path(workspace_id(workspace), root).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}
