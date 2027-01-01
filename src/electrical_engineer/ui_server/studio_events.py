"""Thread-safe SSE fan-out for studio sessions, whichever process saved them."""

from __future__ import annotations

import asyncio
import json
import queue
import time
from collections.abc import AsyncIterator
from functools import partial
from pathlib import Path
from typing import Any

from electrical_engineer.runner.runs import PerVisitorLists
from electrical_engineer.studio_kernel.session import read_json, session_event

_subscribers: dict[str, list[queue.Queue]] = PerVisitorLists()

_HEARTBEAT_S = 15.0
_POLL_S = 0.2


def publish(session_id: str, event: dict[str, Any]) -> None:
    payload = {"session_id": session_id, **event}
    for q in list(_subscribers.get(session_id, [])):
        try:
            q.put_nowait(payload)
        except queue.Full:
            pass


def _session_file(session_id: str) -> Path | None:
    """The session's file, in whichever registered studio has this kind of id."""
    from electrical_engineer.studio_kernel.registry import studios

    try:
        return next((s.sessions.path(session_id) for s in studios() if s.sessions and session_id.startswith(s.sessions.prefix)), None)
    except ValueError:  # not a name a session can have
        return None


def _stamp(path: Path | None) -> tuple[int, int] | None:
    try:
        st = path.stat() if path else None
    except OSError:
        return None
    return (st.st_mtime_ns, st.st_ino) if st else None


def _saved_event(path: Path | None) -> dict[str, Any] | None:
    """The event for the session as it is on disk; None when there is no file or it is damaged."""
    try:
        data = read_json(path) if path else None
    except (OSError, ValueError):
        return None
    return session_event(data) if isinstance(data, dict) else None


async def sse_stream(session_id: str) -> AsyncIterator[str]:
    q: queue.Queue = queue.Queue(maxsize=64)
    _subscribers[session_id].append(q)
    loop = asyncio.get_running_loop()
    try:
        path = _session_file(session_id)
        stamp = _stamp(path)
        saved = await loop.run_in_executor(None, _saved_event, path)
        seen = (saved or {}).get("revision") or 0  # the last revision this page was told about
        from_disk = 0  # the last one found on disk: publish() may still bring the same one
        hello = {"session_id": session_id, "type": "hello", "revision": seen}
        yield f"data: {json.dumps(hello)}\n\n"
        yield ": connected\n\n"
        last_hb = time.monotonic()
        while True:
            try:
                item = await loop.run_in_executor(None, partial(q.get, timeout=_POLL_S))
            except queue.Empty:
                # An agent edits from another process (MCP stdio, CLI), where publish() reaches no
                # page, so watch the file too. The revision tells an edit that was already announced.
                cur = _stamp(path)
                if cur is not None and cur != stamp:
                    stamp = cur
                    saved = await loop.run_in_executor(None, _saved_event, path)
                    if saved and saved["revision"] != seen:
                        seen = from_disk = saved["revision"] or 0
                        yield f"data: {json.dumps({'session_id': session_id, **saved})}\n\n"
                        continue
                now = time.monotonic()
                if now - last_hb >= _HEARTBEAT_S:
                    hb = {"session_id": session_id, "type": "heartbeat", "ts_ms": int(time.time() * 1000)}
                    yield f"data: {json.dumps(hb)}\n\n"
                    last_hb = now
                else:
                    yield ": keep-alive\n\n"
                continue
            revision = item.get("revision") or 0
            if 0 < revision <= from_disk:
                continue
            seen = revision or seen
            yield f"data: {json.dumps(item)}\n\n"
    finally:
        if q in _subscribers.get(session_id, []):
            _subscribers[session_id].remove(q)