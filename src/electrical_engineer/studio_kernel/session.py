"""Session store shared by studios that keep a diagram per session (state kind ``session``).

A session is one JSON file, ``.electrical-engineer/<studio>/<session_id>.json``, holding the diagram,
a revision counter, an op log, undo/redo stacks and presence (who edited last). ``SessionStore``
owns all of that: create, load, save (and publish to the studio's SSE stream), list recent
sessions, log ops, undo and redo. A studio keeps only what is its own: its schema, its goldens and
what an edit does to its diagram. See ``docs/studios/ADDING_A_STUDIO.md``.

Undo model: the top of ``undo_stack`` is always the current diagram. An edit pushes the new diagram
and clears ``redo_stack``; undo moves the top to ``redo_stack``; redo moves it back.

Two writers (threads of the UI server, or an agent's MCP process beside it) take turns: every change
holds ``SessionStore.lock`` from its load to its save. Reading never waits for it.
"""

from __future__ import annotations

import itertools
import json
import os
import sys
import threading
import time
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from functools import wraps
from pathlib import Path
from typing import Any

from electrical_engineer.runner.runs import UnsafePathError, project_path, project_root, safe_join

if os.name == "nt":
    import msvcrt
else:
    import fcntl

UNDO_KEEP = 64
# The op log keeps the last LOG_KEEP entries (a slider drag logs every step).
LOG_KEEP = 500
# Tries for the write lock, up to 0.1 s apart: about 10 s, and a save takes milliseconds.
LOCK_TRIES = 100
_held = threading.local()  # the lock files this thread holds, so a change may call another change


class SessionError(ValueError):
    pass


def _now_ms() -> int:
    return int(time.time() * 1000)


def _copy(value: Any) -> Any:
    return json.loads(json.dumps(value))


def _patiently(action: Callable[[], Any], errors: tuple[type[Exception], ...], tries: int) -> Any:
    """Run ``action``, trying again for a moment: on Windows a file another process has open can't be replaced or read."""
    for i in range(tries):
        try:
            return action()
        except errors:
            if i == tries - 1:
                raise
            time.sleep(min(0.1, 0.005 * 2**i))


def write_file(path: Path, text: str) -> None:
    """Write next to ``path``, then swap it in, so no reader (and no crash) ever sees half a file."""
    tmp = path.with_name(f".{path.name}.{os.getpid()}.{uuid.uuid4().hex[:8]}.tmp")
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        tmp.write_text(text, encoding="utf-8")
        _patiently(lambda: os.replace(tmp, path), (PermissionError,), 25)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def read_json(path: Path) -> Any:
    """The file's JSON. Raises ValueError when it is damaged."""
    # A file that does not parse gets a second look: an older Arc still running may be writing it in place.
    return _patiently(
        lambda: json.loads(_patiently(lambda: path.read_text(encoding="utf-8"), (PermissionError,), 25)), (ValueError,), 4
    )


def append_op(
    payload: dict[str, Any], op: dict[str, Any], author: str, *, snapshot: bool = True, strict: bool = True
) -> dict[str, Any]:
    """Log an op and bump the revision.

    ``snapshot`` pushes the diagram as a new undo step and clears redo (an edit). Create, undo and
    redo pass ``snapshot=False`` because they manage the stacks themselves. ``strict`` refuses an
    author other than human or agent; otherwise it is recorded as agent.
    """
    if author not in ("human", "agent"):
        if strict:
            raise SessionError("author must be human or agent")
        author = "agent"
    revision = int(payload.get("revision") or 0) + 1
    # Same ids as before (op-1, op-2, ...: the revision); they stay unique once the log is trimmed.
    entry = {"id": f"op-{revision}", "ts_ms": _now_ms(), "author": author, **op}
    log = payload.setdefault("op_log", [])
    log.append(entry)
    if len(log) > LOG_KEEP:
        del log[: len(log) - LOG_KEEP]
    payload["revision"] = revision
    payload["updated_at_ms"] = entry["ts_ms"]
    if snapshot and payload.get("diagram") is not None:
        payload.setdefault("undo_stack", []).append(_copy(payload["diagram"]))
        payload["redo_stack"] = []
        if len(payload["undo_stack"]) > UNDO_KEEP:
            payload["undo_stack"] = payload["undo_stack"][-UNDO_KEEP:]
    return entry


def reject_over_cap(count: int, cap: int, what: str) -> None:
    if count > cap:
        raise SessionError(f"{what} cap is {cap}")


def studio_dir(name: str, root: Path) -> Path:
    """Where a studio keeps its files. Whoever writes there creates it: reading must not."""
    safe = "".join(c for c in name if c.isalnum() or c in "-_")
    return root / ".electrical-engineer" / safe


def export_path(text: str) -> Path:
    """Where a tool call may put an export: a ``.json`` file in a visible folder of the project.
    """
    path = project_path(text)
    if path.suffix.lower() != ".json" or any(
        part.startswith(".") for part in path.relative_to(project_root()).parts
    ):
        raise UnsafePathError(
            f"an export must be a .json file, and no folder in its path may start with a dot: {text[:200]!r}"
        )
    return path


def write_export(dest: Path, diagram: dict[str, Any]) -> Path:
    """Write a diagram to ``dest`` and return the path used.

    Only an earlier export of the same studio (same ``schema``) is replaced. Any other file that is
    there belongs to the student, so the export becomes ``name-2.json``, ``name-3.json``, ...
    """
    text = json.dumps(diagram, indent=2)
    for n in itertools.count(1):
        path = dest if n == 1 else dest.with_name(f"{dest.stem}-{n}{dest.suffix}")
        try:
            with path.open("x", encoding="utf-8") as fh:
                fh.write(text)
            return path
        except FileExistsError:
            pass
        except PermissionError:  # what Windows says when a folder has this name
            if not path.is_dir():
                raise
        try:
            old = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if isinstance(old, dict) and old.get("schema") and old.get("schema") == diagram.get("schema"):
            path.write_text(text, encoding="utf-8")
            return path
    raise AssertionError("unreachable")


def relative_time(ts_ms: int) -> str:
    delta = max(0, (_now_ms() - ts_ms) // 1000)
    if delta < 60:
        return "just now"
    if delta < 3600:
        return f"{delta // 60}m ago"
    if delta < 86400:
        return f"{delta // 3600}h ago"
    return f"{delta // 86400}d ago"


def history_flags(payload: dict[str, Any]) -> dict[str, bool]:
    """Whether undo/redo have anything to do (the undo stack's top is the current diagram)."""
    return {"can_undo": len(payload.get("undo_stack") or []) > 1, "can_redo": bool(payload.get("redo_stack"))}


def session_event(payload: dict[str, Any]) -> dict[str, Any]:
    """What an open page is told about a saved session."""
    return {
        "type": "session",
        "revision": payload.get("revision"),
        "presence": payload.get("presence"),
        "last_op": (payload.get("op_log") or [])[-1:],
    }


def _flip_lock(fd: int, take: bool) -> None:
    """Take (or raise at once) or give back the system's lock on an open file. It ends with the process that holds it."""
    if os.name == "nt":
        os.lseek(fd, 0, os.SEEK_SET)
        msvcrt.locking(fd, msvcrt.LK_NBLCK if take else msvcrt.LK_UNLCK, 1)
    else:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB if take else fcntl.LOCK_UN)


def _locked(method: Callable[..., Any]) -> Callable[..., Any]:
    """Run a ``SessionStore`` method holding the store's lock."""

    @wraps(method)
    def run(self: SessionStore, *args: Any, root: Path | None = None, **kwargs: Any) -> Any:
        with self.lock(root):
            return method(self, *args, root=root, **kwargs)

    return run


class SessionStore:
    """File-backed sessions for one studio.

    ``name`` is the folder under ``.electrical-engineer/`` and ``prefix`` starts every session id
    (``cs-``, ``ds-``). ``error`` is the studio's own error type, so callers keep catching what they
    catch today. ``merge_window_ms`` > 0 folds rapid repeats of one edit on one target (typing a
    value digit by digit) into one undo step.
    """

    def __init__(
        self,
        name: str,
        prefix: str,
        *,
        error: type[Exception] = SessionError,
        merge_window_ms: int = 0,
        root: Callable[[], Path] | None = None,
    ) -> None:
        self.name, self.prefix, self.error, self.merge_window_ms = name, prefix, error, merge_window_ms
        self._default_root = root

    # --- files -------------------------------------------------------------------------------

    def dir(self, root: Path | None = None) -> Path:
        if root is None:
            if self._default_root is None:
                from electrical_engineer.runner.runs import project_root

                root = project_root()
            else:
                root = self._default_root()
        return studio_dir(self.name, root)

    @contextmanager
    def lock(self, root: Path | None = None) -> Iterator[None]:
        """Let no other thread or process change this studio's sessions meanwhile. Hold it from load to save.

        A thread that holds it may take it again. Loading does not need it.
        """
        # ponytail: one lock for the studio's folder; one per session if edits to different sessions ever queue up.
        path = str((self.dir(root) / ".lock").resolve())
        held: set[str] = _held.__dict__.setdefault("paths", set())
        if path in held:
            yield
            return
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "ab") as fh:
            try:
                _patiently(lambda: _flip_lock(fh.fileno(), True), (PermissionError, BlockingIOError), LOCK_TRIES)
            except (PermissionError, BlockingIOError):
                raise self.error("another change is still being saved; try again") from None
            held.add(path)
            try:
                yield
            finally:
                held.discard(path)
                _flip_lock(fh.fileno(), False)

    def new_id(self) -> str:
        return f"{self.prefix}{uuid.uuid4().hex[:12]}"

    def path(self, session_id: str, root: Path | None = None) -> Path:
        # Refuse a bad id, never strip it: callers also use the id as given for runs/<id>.
        return safe_join(self.dir(root), f"{session_id}.json")

    def load(self, session_id: str, root: Path | None = None) -> dict[str, Any]:
        path = self.path(session_id, root)
        if not path.is_file():
            raise self.error(f"unknown session {session_id}")
        try:
            data = read_json(path)
        except ValueError:
            data = None
        if not isinstance(data, dict):
            raise self.error("corrupt session file")
        return data

    def set_aside(self, session_id: str, root: Path | None = None) -> str:
        """Keep a damaged session file under another name (which ``list`` ignores); returns that name."""
        path = self.path(session_id, root)
        kept = path.with_name(f"{path.name}.damaged-{_now_ms()}")
        _patiently(lambda: os.replace(path, kept), (PermissionError,), 25)
        return kept.name

    def save(self, session_id: str, payload: dict[str, Any], root: Path | None = None) -> None:
        with self.lock(root):
            write_file(self.path(session_id, root), json.dumps(payload, indent=2))
        # Not loaded means no page listens in this process; loading it here would hold up the other writers for seconds.
        publish = getattr(sys.modules.get("electrical_engineer.ui_server.studio_events"), "publish", None)
        if publish:
            publish(session_id, session_event(payload))

    # --- lifecycle ---------------------------------------------------------------------------

    def create(
        self,
        diagram: dict[str, Any],
        *,
        author: str,
        target: str,
        detail: dict[str, Any] | None = None,
        session_id: str | None = None,
        extra: dict[str, Any] | None = None,
        presence_author: str = "system",
        root: Path | None = None,
    ) -> dict[str, Any]:
        """Start a session on ``diagram`` (the first undo step) and save it.

        ``session_id`` defaults to a new random id; pass one for a stable id (a run's session).
        """
        sid = session_id or self.new_id()
        payload: dict[str, Any] = {
            "session_id": sid,
            "revision": 0,
            "diagram": diagram,
            "op_log": [],
            "undo_stack": [_copy(diagram)],
            "redo_stack": [],
            "presence": {"agent_editing": False, "last_author": presence_author, "highlight_until_ms": 0},
            "updated_at_ms": _now_ms(),
            **(extra or {}),
        }
        op: dict[str, Any] = {"op": "create", "target": target}
        if detail is not None:
            op["detail"] = detail
        append_op(payload, op, author, snapshot=False, strict=False)
        self.save(sid, payload, root)
        return payload

    def list(
        self, root: Path | None = None, *, limit: int = 12, keep: Callable[[str, str], bool] | None = None
    ) -> list[dict[str, Any]]:
        """Most recently changed sessions with a title. ``keep(session_id, title)`` filters more."""
        items: list[dict[str, Any]] = []
        for path in sorted(self.dir(root).glob(f"{self.prefix}*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if not isinstance(data, dict):
                continue
            sid = str(data.get("session_id") or path.stem)
            title = str((data.get("diagram") or {}).get("title") or "").strip()
            if not title or (keep is not None and not keep(sid, title)):
                continue
            updated = int(data.get("updated_at_ms") or 0)
            items.append(
                {
                    "session_id": sid,
                    "title": title,
                    "relative_time": relative_time(updated) if updated else "",
                    "revision": data.get("revision") or 0,
                    "updated_at_ms": updated,
                }
            )
            if len(items) >= limit:
                break
        return items

    # --- edits -------------------------------------------------------------------------------

    def _merges_with_last(self, payload: dict[str, Any], op: str, target: str | None, author: str) -> bool:
        if not self.merge_window_ms or target is None:
            return False
        if payload.get("redo_stack") or len(payload.get("undo_stack") or []) < 2:
            return False
        log = payload.get("op_log") or []
        last = log[-1] if log else None
        if not last or last.get("op") != op or last.get("target") != target or last.get("author") != author:
            return False
        return _now_ms() - int(last.get("ts_ms") or 0) <= self.merge_window_ms

    @_locked
    def commit(
        self,
        session_id: str,
        diagram: dict[str, Any],
        *,
        author: str,
        op: str,
        target: str | None = None,
        detail: dict[str, Any] | None = None,
        agent_hold_ms: int = 0,
        also: Callable[[dict[str, Any]], None] | None = None,
        root: Path | None = None,
    ) -> dict[str, Any]:
        """Save an edited diagram as one undo step (or fold it into the last, see merge_window_ms).

        An edit that changes nothing is logged but adds no undo step. ``agent_hold_ms`` keeps the
        "agent is editing" badge up that long after an agent's edit. ``also(payload)`` changes
        fields outside the diagram (which view is open) in the same revision; they are not undone.
        """
        payload = self.load(session_id, root)
        if also is not None:
            also(payload)
        unchanged = diagram == payload.get("diagram")
        merge = self._merges_with_last(payload, op, target, author)
        payload["diagram"] = diagram
        body: dict[str, Any] = {"op": op, "target": target}
        if detail:
            body["detail"] = detail
        entry = append_op(payload, body, author, snapshot=not (unchanged or merge), strict=False)
        if merge and not unchanged:
            payload["undo_stack"][-1] = _copy(diagram)
            payload["redo_stack"] = []
        now = _now_ms()
        presence = payload.setdefault("presence", {"agent_editing": False, "last_author": author, "highlight_until_ms": 0})
        presence["last_author"] = author
        presence["agent_editing"] = author == "agent"
        presence["highlight_until_ms"] = now + (4000 if author == "agent" else 1500)
        if author == "agent" and agent_hold_ms:
            presence["agent_editing_until_ms"] = now + agent_hold_ms
        self.save(session_id, payload, root)
        return {
            "session_id": session_id,
            "revision": payload["revision"],
            "diagram": diagram,
            "last_op": entry,
            "presence": presence,
            **history_flags(payload),
        }

    @_locked
    def update(
        self,
        session_id: str,
        change: Callable[[dict[str, Any]], None],
        *,
        author: str,
        op: str,
        target: str | None = None,
        detail: dict[str, Any] | None = None,
        root: Path | None = None,
    ) -> dict[str, Any]:
        """Change the session outside the diagram (which view is open, a note): logged, not an undo step.

        ``change(payload)`` edits the payload in place; it must not touch ``diagram`` or the stacks.
        """
        payload = self.load(session_id, root)
        before = (_copy(payload.get("diagram")), list(payload.get("undo_stack") or []))
        change(payload)
        if (payload.get("diagram"), list(payload.get("undo_stack") or [])) != before:
            raise self.error("update() must not change the diagram; use commit()")
        body: dict[str, Any] = {"op": op, "target": target}
        if detail:
            body["detail"] = detail
        append_op(payload, body, author, snapshot=False, strict=False)
        presence = payload.setdefault("presence", {"agent_editing": False, "last_author": author, "highlight_until_ms": 0})
        presence["last_author"] = author
        self.save(session_id, payload, root)
        return payload

    @_locked
    def undo(self, session_id: str, *, author: str = "human", root: Path | None = None) -> dict[str, Any]:
        payload = self.load(session_id, root)
        stack = payload.get("undo_stack") or []
        if len(stack) < 2:
            raise self.error("nothing to undo")
        current = stack.pop()
        # Older sessions may hold repeated snapshots; skip any identical to the current diagram.
        while len(stack) > 1 and stack[-1] == current:
            stack.pop()
        payload.setdefault("redo_stack", []).append(current)
        payload["diagram"] = _copy(stack[-1])
        append_op(payload, {"op": "undo"}, author, snapshot=False, strict=False)
        self.save(session_id, payload, root)
        return {"session_id": session_id, "diagram": payload["diagram"], "revision": payload["revision"], **history_flags(payload)}

    @_locked
    def redo(self, session_id: str, *, author: str = "human", root: Path | None = None) -> dict[str, Any]:
        payload = self.load(session_id, root)
        rstack = payload.get("redo_stack") or []
        if not rstack:
            raise self.error("nothing to redo")
        restored = rstack.pop()
        payload["diagram"] = _copy(restored)
        payload.setdefault("undo_stack", []).append(restored)
        append_op(payload, {"op": "redo"}, author, snapshot=False, strict=False)
        self.save(session_id, payload, root)
        return {"session_id": session_id, "diagram": payload["diagram"], "revision": payload["revision"], **history_flags(payload)}
