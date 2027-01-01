"""Signals Studio workspaces, on the shared kernel ``SessionStore`` (op log, undo/redo, presence).

A workspace holds every view's parameters (the undoable "diagram"), plus which view is open and
whether it animates (navigation: logged, not undo steps), notes, and an optional run binding.
``default`` is the one shared workspace the studio opens with, so a student and an agent who
name no workspace share it as before. A run gets its own (``run-<run_id>``).

A damaged file opens with defaults for whatever no longer reads, and is kept beside the new one as
``sg-<workspace>.json.damaged-<time>``.

Files under ``<project>/.electrical-engineer/signals_studio/``: ``sg-<workspace>.json`` per
workspace, and ``results/<workspace>.json`` for the readouts the open browser last reported. An
older single ``state.json`` is copied into the default workspace the first time it is opened.

``load_state`` returns the flat shape the studio page has always read (``revision``, ``view``,
``running``, ``views``, ``log``, ``last_author``) plus ``workspace``, ``can_undo``, ``can_redo``,
``notes`` and ``run_binding``.
"""

from __future__ import annotations

import json
import re
import time
from collections.abc import Callable
from functools import wraps
from pathlib import Path
from typing import Any

from electrical_engineer.runner.runs import project_root, safe_join
from electrical_engineer.signals_studio.schema import (
    VIEWS,
    SignalsStudioError,
    defaults,
    validate_patch,
)
from electrical_engineer.studio_kernel.session import (
    SessionStore,
    read_json,
    studio_dir,
    write_file,
)

DEFAULT = "default"
PREFIX = "sg-"
LOG_SHOWN = 50
NOTES_KEEP = 100
# Slider drags on one field within this window are one undo step.
MERGE_WINDOW_MS = 1500

# root is looked up through this module at call time, so tests can patch state.project_root.
STORE = SessionStore("signals_studio", PREFIX, error=SignalsStudioError, merge_window_ms=MERGE_WINDOW_MS, root=lambda: project_root())

_WS = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def _locked(change: Callable[..., Any]) -> Callable[..., Any]:
    """Hold the store's lock for a whole change, from reading the workspace to saving it."""

    @wraps(change)
    def run(*args: Any, root: Path | None = None, **kwargs: Any) -> Any:
        with STORE.lock(root):
            return change(*args, root=root, **kwargs)

    return run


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


def _same_kind(default: Any, saved: Any) -> bool:
    """Is the saved value the kind of thing this field holds (number, text, yes/no, list, object)?"""
    if isinstance(default, bool) or isinstance(saved, bool):
        return isinstance(default, bool) and isinstance(saved, bool)
    if isinstance(default, (int, float)):
        return isinstance(saved, (int, float))
    return isinstance(saved, type(default))


def _view(base: dict[str, Any], saved: Any) -> dict[str, Any]:
    """A view's values over its defaults; a value of the wrong kind falls back to the default."""
    if not isinstance(saved, dict):
        return dict(base)
    return {**base, **{k: v for k, v in saved.items() if k not in base or _same_kind(base[k], v)}}


def _complete(views: Any) -> dict[str, Any]:
    base = defaults()
    views = views if isinstance(views, dict) else {}
    return {v: _view(base[v], views.get(v, {})) for v in VIEWS}


def _damaged(payload: dict[str, Any]) -> bool:
    """Is some part of the file not what this studio writes (a view stored as text, a log that is no list)?"""
    diagram = payload.get("diagram")
    views = diagram.get("views") if isinstance(diagram, dict) else None
    if not isinstance(views, dict):
        return True
    base = defaults()
    if any(not isinstance(views[v], dict) or any(k in base[v] and not _same_kind(base[v][k], x) for k, x in views[v].items()) for v in VIEWS if v in views):
        return True
    lists = [payload.get(k) or [] for k in ("op_log", "undo_stack", "redo_stack", "notes")]
    if any(not isinstance(rows, list) or any(not isinstance(r, dict) for r in rows) for rows in lists):
        return True
    return not isinstance(payload.get("revision") or 0, int) or not isinstance(payload.get("presence") or {}, dict)


def _legacy(root: Path) -> dict[str, Any] | None:
    path = studio_dir("signals_studio", root) / "state.json"
    try:
        data = read_json(path)
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def _salvage(payload: dict[str, Any], sid: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """(what the diagram held, the fields beside it) of a damaged file, keeping only what still reads."""
    diagram = payload.get("diagram") if isinstance(payload.get("diagram"), dict) else {}
    binding = payload.get("run_binding")
    notes = payload.get("notes")
    extra: dict[str, Any] = {
        "notes": [
            *([n for n in notes if isinstance(n, dict)] if isinstance(notes, list) else []),
            {"at_ms": _now_ms(), "author": "agent", "view": None,
             "text": f"This workspace's file was damaged. What could be read was kept; the rest is back to its defaults. The damaged file is kept beside it, as {sid}.json.damaged-(time)."},
        ]
    }
    if isinstance(binding, dict) and _WS.match(str(binding.get("run_id"))):
        extra["run_binding"] = {"run_id": binding["run_id"]}
    title = diagram.get("title") if isinstance(diagram.get("title"), str) else None
    return {**payload, "title": title, "views": diagram.get("views")}, extra


def _ensure(
    sid: str, root: Path | None, *, title: str | None = None, run_id: str | None = None, write: bool = True
) -> dict[str, Any]:
    """The stored workspace, or a new one: saved, unless ``write`` is off (reading must not create files).

    A damaged file is not an error: the workspace opens with what in it still reads and defaults for
    the rest, and the file is kept under another name before anything is saved in its place.
    """
    old: dict[str, Any] = {}
    kept_fields: dict[str, Any] = {}
    detail: dict[str, Any] | None = None
    damaged = STORE.path(sid, root).is_file()
    if damaged:
        try:
            payload = STORE.load(sid, root)
        except SignalsStudioError:
            payload = {}
        if payload and not _damaged(payload):
            return payload
        old, kept_fields = _salvage(payload, sid)
    elif sid == PREFIX + DEFAULT:
        old = _legacy(_root(root)) or {}
        detail = {"migrated": "state.json"} if old else None
    extra: dict[str, Any] = {
        "view": old.get("view") if old.get("view") in VIEWS else VIEWS[0],
        "running": old.get("running") is True,
        "notes": [],
    }
    if run_id:
        extra["run_binding"] = {"run_id": run_id}
    extra.update(kept_fields)
    name = title or (old.get("title") if damaged else None) or ("Default workspace" if sid == PREFIX + DEFAULT else _short(sid))
    diagram = {"title": name, "views": _complete(old.get("views"))}
    if not write:  # what create() would store, so the first edit continues from the same revision
        return {"diagram": diagram, "revision": 1, "updated_at_ms": _now_ms(), **extra}
    if damaged:
        detail = {"recovered": STORE.set_aside(sid, root)}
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
    """A workspace's state; the defaults, not yet saved, when nobody has changed it."""
    sid = workspace_id(workspace)
    return _flat(_ensure(sid, root, write=False), sid)


def _author(author: str) -> str:
    if author not in ("human", "agent"):
        raise SignalsStudioError('author must be "human" or "agent"')
    return author


@_locked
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


@_locked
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


@_locked
def undo(*, author: str = "human", workspace: str | None = None, root: Path | None = None) -> dict[str, Any]:
    sid = workspace_id(workspace)
    _ensure(sid, root)
    STORE.undo(sid, author=_author(author), root=root)
    return load_state(root, workspace=sid)


@_locked
def redo(*, author: str = "human", workspace: str | None = None, root: Path | None = None) -> dict[str, Any]:
    sid = workspace_id(workspace)
    _ensure(sid, root)
    STORE.redo(sid, author=_author(author), root=root)
    return load_state(root, workspace=sid)


@_locked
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
    rows = STORE.list(root, limit=limit)
    if not STORE.path(PREFIX + DEFAULT, root).is_file():
        rows.append({"session_id": PREFIX + DEFAULT, "title": "Default workspace", "relative_time": "", "revision": 1, "updated_at_ms": 0})
    for row in rows:
        row["workspace"] = _short(row.pop("session_id"))
    return rows


@_locked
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
    return safe_join(studio_dir("signals_studio", _root(root)), "results", f"{sid}.json")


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
    with STORE.lock(root):
        data = load_results(root, workspace=workspace)
        data[view] = {"revision": int(revision), "at_ms": _now_ms(), "readouts": clean}
        write_file(path, json.dumps(data, indent=2))


def load_results(root: Path | None = None, *, workspace: str | None = None) -> dict[str, Any]:
    try:
        data = read_json(_results_path(workspace_id(workspace), root))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}
