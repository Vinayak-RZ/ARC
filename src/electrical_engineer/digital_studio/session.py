"""Persistent Digital Studio sessions with operation log and undo."""

from __future__ import annotations

import json
import time
import uuid
from pathlib import Path
from typing import Any

from electrical_engineer.digital_studio.schema import StudioError, empty_diagram, parse_diagram
from electrical_engineer.digital_studio.sync import table_from_fsm
from electrical_engineer.runner.runs import project_root


def _studio_dir(root: Path | None = None) -> Path:
    d = (root or project_root()) / ".electrical-engineer" / "digital_studio"
    d.mkdir(parents=True, exist_ok=True)
    return d


def new_session_id() -> str:
    return f"ds-{uuid.uuid4().hex[:12]}"


def session_path(session_id: str, root: Path | None = None) -> Path:
    sid = "".join(c for c in session_id if c.isalnum() or c in "-_")
    return _studio_dir(root) / f"{sid}.json"


def load_session(session_id: str, root: Path | None = None) -> dict[str, Any]:
    path = session_path(session_id, root)
    if not path.is_file():
        raise StudioError(f"unknown session {session_id}")
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise StudioError("corrupt session file")
    return data


def save_session(session_id: str, payload: dict[str, Any], root: Path | None = None) -> None:
    path = session_path(session_id, root)
    path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    try:
        from electrical_engineer.ui_server.studio_events import publish

        publish(
            session_id,
            {
                "type": "session",
                "revision": payload.get("revision"),
                "presence": payload.get("presence"),
                "last_op": (payload.get("op_log") or [])[-1:] if payload.get("op_log") else [],
            },
        )
    except ImportError:
        pass


def create_session(
    title: str = "Digital Studio",
    root: Path | None = None,
    *,
    golden: str | None = None,
) -> dict[str, Any]:
    from electrical_engineer.digital_studio.goldens import GOLDENS

    sid = new_session_id()
    diagram = empty_diagram(title)
    if golden and golden in GOLDENS:
        diagram = parse_diagram(GOLDENS[golden]())
        diagram["title"] = title
        diagram["meta"]["golden_id"] = golden
        if diagram["fsm"]["states"]:
            diagram = table_from_fsm(diagram)
    payload = {
        "session_id": sid,
        "revision": 0,
        "diagram": diagram,
        "op_log": [],
        "undo_stack": [],
        "redo_stack": [],
        "presence": {"agent_editing": False, "last_author": "system", "highlight_until_ms": 0},
        "updated_at_ms": int(time.time() * 1000),
        "last_sim_revision": None,
        "last_sim": None,
    }
    # The undo stack always starts with exactly the initial diagram (its top is the current state).
    payload["undo_stack"] = [json.loads(json.dumps(diagram))]
    _append_op(
        payload,
        {"op": "create", "target": golden or "blank", "detail": {"title": title}},
        "agent" if golden else "human",
        snapshot=False,
    )
    save_session(sid, payload, root)
    return payload


def _relative_time_ms(ts_ms: int) -> str:
    delta = max(0, int(time.time() * 1000 - ts_ms) // 1000)
    if delta < 60:
        return "just now"
    if delta < 3600:
        return f"{delta // 60}m ago"
    if delta < 86400:
        return f"{delta // 3600}h ago"
    return f"{delta // 86400}d ago"


def list_sessions(root: Path | None = None, *, limit: int = 12) -> list[dict[str, Any]]:
    d = _studio_dir(root)
    items: list[dict[str, Any]] = []
    if not d.is_dir():
        return items
    for path in sorted(d.glob("ds-*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if not isinstance(data, dict):
            continue
        diagram = data.get("diagram") or {}
        sid = str(data.get("session_id") or path.stem)
        title = str(diagram.get("title") or "").strip()
        if not title:
            continue
        updated = int(data.get("updated_at_ms") or 0)
        items.append(
            {
                "session_id": sid,
                "title": title,
                "relative_time": _relative_time_ms(updated) if updated else "",
                "revision": data.get("revision") or 0,
                "updated_at_ms": updated,
            }
        )
        if len(items) >= limit:
            break
    return items


def _append_op(
    payload: dict[str, Any], op: dict[str, Any], author: str, *, snapshot: bool = True
) -> dict[str, Any]:
    """Log an op and bump the revision.

    ``snapshot`` pushes the diagram as a new undo step and clears redo (edits). Create, undo and
    redo pass ``snapshot=False`` because they manage the stacks themselves.
    """
    entry = {
        "id": f"op-{len(payload.get('op_log') or []) + 1}",
        "ts_ms": int(time.time() * 1000),
        "author": author if author in ("human", "agent") else "agent",
        **op,
    }
    payload.setdefault("op_log", []).append(entry)
    payload["revision"] = int(payload.get("revision") or 0) + 1
    payload["updated_at_ms"] = entry["ts_ms"]
    if snapshot:
        payload.setdefault("undo_stack", []).append(json.loads(json.dumps(payload.get("diagram"))))
        payload["redo_stack"] = []
        if len(payload["undo_stack"]) > 64:
            payload["undo_stack"] = payload["undo_stack"][-64:]
    return entry


MERGE_WINDOW_MS = 1500


def history_flags(payload: dict[str, Any]) -> dict[str, bool]:
    """Whether undo/redo have anything to do (the undo stack's top is the current diagram)."""
    return {
        "can_undo": len(payload.get("undo_stack") or []) > 1,
        "can_redo": bool(payload.get("redo_stack")),
    }


def _merges_with_last(payload: dict[str, Any], op: str, target: str | None, author: str) -> bool:
    """Rapid repeats of one edit on one target (typing a delay digit by digit) form one undo step."""
    if target is None or payload.get("redo_stack") or len(payload.get("undo_stack") or []) < 2:
        return False
    log = payload.get("op_log") or []
    last = log[-1] if log else None
    if not last or last.get("op") != op or last.get("target") != target or last.get("author") != author:
        return False
    return int(time.time() * 1000) - int(last.get("ts_ms") or 0) <= MERGE_WINDOW_MS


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
    payload = load_session(session_id, root)
    parsed = parse_diagram(diagram)
    if auto_sync_table and parsed["meta"].get("sync", "from_fsm") == "from_fsm" and parsed["fsm"]["states"]:
        parsed = table_from_fsm(parsed)
    unchanged = parsed == payload.get("diagram")
    merge = _merges_with_last(payload, op, target, author)
    payload["diagram"] = parsed
    body: dict[str, Any] = {"op": op, "target": target}
    if detail:
        body["detail"] = detail
    entry = _append_op(payload, body, author, snapshot=not (unchanged or merge))
    if merge and not unchanged:
        payload["undo_stack"][-1] = json.loads(json.dumps(parsed))
        payload["redo_stack"] = []
    presence = payload.setdefault(
        "presence",
        {"agent_editing": False, "last_author": author, "highlight_until_ms": 0},
    )
    presence["last_author"] = author
    presence["agent_editing"] = author == "agent"
    presence["highlight_until_ms"] = int(time.time() * 1000) + (4000 if author == "agent" else 1500)
    save_session(session_id, payload, root)
    return {
        "session_id": session_id,
        "revision": payload["revision"],
        "diagram": parsed,
        "last_op": entry,
        "presence": presence,
        **history_flags(payload),
    }


def undo(session_id: str, *, author: str = "human", root: Path | None = None) -> dict[str, Any]:
    payload = load_session(session_id, root)
    stack = payload.get("undo_stack") or []
    if len(stack) < 2:
        raise StudioError("nothing to undo")
    current = stack.pop()
    # older sessions may hold repeated snapshots; skip any identical to the current diagram
    while len(stack) > 1 and stack[-1] == current:
        stack.pop()
    payload.setdefault("redo_stack", []).append(current)
    payload["diagram"] = json.loads(json.dumps(stack[-1]))
    _append_op(payload, {"op": "undo"}, author, snapshot=False)
    save_session(session_id, payload, root)
    return {
        "session_id": session_id,
        "diagram": payload["diagram"],
        "revision": payload["revision"],
        **history_flags(payload),
    }


def redo(session_id: str, *, author: str = "human", root: Path | None = None) -> dict[str, Any]:
    payload = load_session(session_id, root)
    rstack = payload.get("redo_stack") or []
    if not rstack:
        raise StudioError("nothing to redo")
    restored = rstack.pop()
    payload["diagram"] = json.loads(json.dumps(restored))
    payload.setdefault("undo_stack", []).append(restored)
    _append_op(payload, {"op": "redo"}, author, snapshot=False)
    save_session(session_id, payload, root)
    return {
        "session_id": session_id,
        "diagram": payload["diagram"],
        "revision": payload["revision"],
        **history_flags(payload),
    }


def store_sim_result(
    session_id: str,
    result: dict[str, Any],
    *,
    root: Path | None = None,
) -> dict[str, Any]:
    payload = load_session(session_id, root)
    payload["last_sim"] = result
    payload["last_sim_revision"] = payload.get("revision")
    save_session(session_id, payload, root)
    return payload
