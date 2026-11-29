"""op_log and cap checks shared by new studios. Control and Digital keep their own stores."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any


class SessionError(ValueError):
    pass


def append_op(payload: dict[str, Any], op: dict[str, Any], author: str) -> dict[str, Any]:
    if author not in ("human", "agent"):
        raise SessionError("author must be human or agent")
    entry = {
        "id": f"op-{len(payload.get('op_log') or []) + 1}",
        "ts_ms": int(time.time() * 1000),
        "author": author,
        **op,
    }
    payload.setdefault("op_log", []).append(entry)
    payload["revision"] = int(payload.get("revision") or 0) + 1
    payload["updated_at_ms"] = entry["ts_ms"]
    diagram = payload.get("diagram")
    if diagram is not None:
        snapshot = json.loads(json.dumps(diagram))
        payload.setdefault("undo_stack", []).append(snapshot)
        if len(payload["undo_stack"]) > 64:
            payload["undo_stack"] = payload["undo_stack"][-64:]
    payload["redo_stack"] = []
    return entry


def reject_over_cap(count: int, cap: int, what: str) -> None:
    if count > cap:
        raise SessionError(f"{what} cap is {cap}")


def studio_dir(name: str, root: Path) -> Path:
    safe = "".join(c for c in name if c.isalnum() or c in "-_")
    d = root / ".electrical-engineer" / safe
    d.mkdir(parents=True, exist_ok=True)
    return d
