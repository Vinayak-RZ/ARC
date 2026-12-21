"""The studio's MCP tools and its ``StudioSpec``.

1. ``TOOL_DEFS``: every name starts with the prefix; every ``inputSchema`` is an object whose
   ``required`` keys are in ``properties``.
2. ``handle_tool(name, args)`` returns a plain dict. Report a bad request as
   ``{"ok": False, "error": "<what to fix>"}``; the registry adds ``ok`` and ``waits``, and turns a
   raised ``KeyError`` / ``ValueError`` into an error result. Never block on a human.
3. ``STUDIO`` at the bottom; add this module's path to ``studio_kernel.registry.STUDIO_MODULES``.
"""

from __future__ import annotations

from typing import Any

from electrical_engineer.studio_kernel.registry import StudioSpec

from . import session
from .compute import compute

PREFIX = "example_studio_"
_SID = {"type": "string", "description": "session id from example_studio_create"}

TOOL_DEFS: list[dict[str, Any]] = [
    {
        "name": PREFIX + "create",
        "description": "Start a saved RC session. Returns its session_id.",
        "inputSchema": {"type": "object", "properties": {"title": {"type": "string"}}},
    },
    {
        "name": PREFIX + "set",
        "description": "Change r_ohm and/or c_farad in a session (undoable).",
        "inputSchema": {
            "type": "object",
            "properties": {"session_id": _SID, "r_ohm": {"type": "number"}, "c_farad": {"type": "number"}},
            "required": ["session_id"],
        },
    },
    {
        "name": PREFIX + "compute",
        "description": "Time constant and cutoff of a session's RC section, or of r_ohm/c_farad given directly.",
        "inputSchema": {
            "type": "object",
            "properties": {"session_id": _SID, "r_ohm": {"type": "number"}, "c_farad": {"type": "number"}},
        },
    },
    {
        "name": PREFIX + "undo",
        "description": "Undo the last change to a session.",
        "inputSchema": {"type": "object", "properties": {"session_id": _SID}, "required": ["session_id"]},
    },
]


def handle_tool(name: str, args: dict[str, Any]) -> dict[str, Any]:
    if name == PREFIX + "create":
        return session.create_session(str(args.get("title") or "Untitled"), author="agent")
    if name == PREFIX + "set":
        values = {k: args[k] for k in ("r_ohm", "c_farad") if k in args}
        return session.set_values(str(args["session_id"]), values, author="agent")
    if name == PREFIX + "compute":
        if args.get("session_id"):
            d = session.STORE.load(str(args["session_id"]))["diagram"]
            return compute(d["r_ohm"], d["c_farad"])
        return compute(float(args["r_ohm"]), float(args["c_farad"]))
    if name == PREFIX + "undo":
        return session.STORE.undo(str(args["session_id"]))
    return {"ok": False, "error": f"unknown tool {name}"}


STUDIO = StudioSpec(
    id="example",
    title="Example Studio",
    tool_prefix=PREFIX,
    state="session",
    tools=tuple(TOOL_DEFS),
    handle=handle_tool,
    sessions=session.STORE,
    # A real studio: "electrical_engineer.ui_server.example_studio_routes:register_example_studio_routes".
    routes="example_studio.routes:register_example_studio_routes",
    ui_tab=None,  # set to the tab of your card in ui/src/studio-engine/catalog.js
    summary="Template: an RC section in saved, undoable sessions. Copy, rename, replace the model.",
)
